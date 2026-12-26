import { randomUUID } from "node:crypto";
import {
  MAX_VOUCHER_SYNC_PAGE,
  type DeviceVoucherChange,
  type DeviceVoucherChangesResponse,
  type DeviceVoucherInventoryResponse,
  type DeviceVoucherRedemptionView,
  type DeviceVoucherView,
  type VoucherRedemptionRequest,
} from "@memori-abadi/contracts";
import {
  getPrisma,
  Prisma,
  type Photobox,
  type Voucher,
  type VoucherRedemption,
  type VoucherStatus,
} from "@memori-abadi/database";
import { generateVoucherCode, hashVoucherCode, normalizeVoucherCode, voucherCodeHint } from "./codes";
import { openVoucherCode, sealVoucherCode } from "./crypto";
import { VoucherAdminError, VoucherError } from "./errors";

const FUTURE_SKEW_MS = 5 * 60_000;
const DEFAULT_PAGE = 100;

export type DeviceVoucherContext = Pick<Photobox, "id" | "organizationId">;

type LockedVoucher = {
  id: string;
  organizationId: string;
  photoboxId: string;
  status: VoucherStatus;
  expiresAt: Date;
  version: number;
};

function encodeCursor(at: Date, id: string): string {
  return Buffer.from(JSON.stringify({ t: at.toISOString(), id }), "utf8").toString("base64url");
}

function decodeCursor(cursor: string | undefined): { at: Date; id: string } | null {
  if (!cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")) as { t?: unknown; id?: unknown };
    if (typeof parsed.t !== "string" || typeof parsed.id !== "string") return null;
    const at = new Date(parsed.t);
    if (Number.isNaN(at.getTime())) return null;
    return { at, id: parsed.id };
  } catch {
    return null;
  }
}

function pageSize(limit: number | undefined): number {
  return Math.min(Math.max(limit ?? DEFAULT_PAGE, 1), MAX_VOUCHER_SYNC_PAGE);
}

function effectiveStatus(voucher: Pick<Voucher, "status" | "expiresAt">, now: Date): VoucherStatus {
  if (voucher.status === "UNUSED" && voucher.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return voucher.status;
}

function toDeviceView(voucher: Voucher, now: Date): DeviceVoucherView {
  return {
    id: voucher.id,
    code: openVoucherCode(voucher.codeEnc),
    status: effectiveStatus(voucher, now),
    expiresAt: voucher.expiresAt.toISOString(),
    updatedAt: voucher.updatedAt.toISOString(),
    version: voucher.version,
    photoboxId: voucher.photoboxId,
    batchId: voucher.batchId,
  };
}

function toRedemptionView(row: VoucherRedemption): DeviceVoucherRedemptionView {
  return {
    eventId: row.eventId,
    voucherId: row.voucherId,
    status: row.status,
    source: row.source,
    redeemedAt: row.redeemedAt.toISOString(),
    confirmedAt: row.confirmedAt?.toISOString() ?? null,
    conflictReason: row.conflictReason,
  };
}

async function recordInventoryEvent(
  tx: Prisma.TransactionClient,
  voucher: Pick<Voucher, "id" | "organizationId" | "photoboxId">,
  kind: "UPSERT" | "REMOVE",
  photoboxId = voucher.photoboxId,
): Promise<void> {
  await tx.voucherInventoryEvent.create({
    data: {
      organizationId: voucher.organizationId,
      photoboxId,
      voucherId: voucher.id,
      kind,
    },
  });
}

async function bumpVoucher(
  tx: Prisma.TransactionClient,
  id: string,
  data: Prisma.VoucherUpdateInput,
): Promise<Voucher> {
  return tx.voucher.update({
    where: { id },
    data: { ...data, version: { increment: 1 } },
  });
}

/** Persist EXPIRED for unused vouchers whose expiresAt has passed, and emit sync events. */
export async function expireDueVouchers(where: { organizationId?: string; photoboxId?: string }, now = new Date()): Promise<number> {
  const db = getPrisma();
  const due = await db.voucher.findMany({
    where: { ...where, status: "UNUSED", expiresAt: { lte: now } },
    select: { id: true, organizationId: true, photoboxId: true },
  });
  if (due.length === 0) return 0;
  await db.$transaction(async (tx) => {
    for (const row of due) {
      const updated = await tx.voucher.updateMany({
        where: { id: row.id, status: "UNUSED", expiresAt: { lte: now } },
        data: { status: "EXPIRED", version: { increment: 1 } },
      });
      if (updated.count === 1) await recordInventoryEvent(tx, row, "UPSERT");
    }
  });
  return due.length;
}

async function uniqueCode(): Promise<string> {
  const db = getPrisma();
  for (let i = 0; i < 12; i++) {
    const code = generateVoucherCode();
    const hash = hashVoucherCode(code);
    if (!hash) continue;
    const existing = await db.voucher.findUnique({ where: { codeHash: hash }, select: { id: true } });
    if (!existing) return code;
  }
  throw new VoucherAdminError("Could not generate a unique voucher code. Try again.");
}

async function requirePhotoboxInOrg(organizationId: string, photoboxId: string) {
  const box = await getPrisma().photobox.findFirst({
    where: { id: photoboxId, organizationId },
    select: { id: true, name: true, organizationId: true },
  });
  if (!box) throw new VoucherAdminError("That photobox is not in this organization.");
  return box;
}

export type CreatedVoucher = { id: string; code: string; photoboxId: string; expiresAt: Date; batchId: string | null };

export async function createVoucher(input: {
  organizationId: string;
  photoboxId: string;
  expiresAt: Date;
  code?: string;
  batchId?: string | null;
  metadata?: Prisma.InputJsonValue;
}): Promise<CreatedVoucher> {
  if (!(input.expiresAt instanceof Date) || Number.isNaN(input.expiresAt.getTime())) {
    throw new VoucherAdminError("Pick a valid expiration.");
  }
  if (input.expiresAt.getTime() <= Date.now()) throw new VoucherAdminError("Expiration must be in the future.");
  await requirePhotoboxInOrg(input.organizationId, input.photoboxId);

  const code = input.code ? normalizeVoucherCode(input.code) : await uniqueCode();
  if (!code) throw new VoucherAdminError("Voucher codes are 6 characters from the booth alphabet.");
  const codeHash = hashVoucherCode(code);
  if (!codeHash) throw new VoucherAdminError("Voucher codes are 6 characters from the booth alphabet.");

  const db = getPrisma();
  try {
    const voucher = await db.$transaction(async (tx) => {
      const created = await tx.voucher.create({
        data: {
          organizationId: input.organizationId,
          photoboxId: input.photoboxId,
          codeHash,
          codeHint: voucherCodeHint(code),
          codeEnc: sealVoucherCode(code),
          expiresAt: input.expiresAt,
          batchId: input.batchId ?? null,
          ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
        },
      });
      await recordInventoryEvent(tx, created, "UPSERT");
      return created;
    });
    return { id: voucher.id, code, photoboxId: voucher.photoboxId, expiresAt: voucher.expiresAt, batchId: voucher.batchId };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new VoucherAdminError("That voucher code is already in use.");
    }
    throw err;
  }
}

export async function createVoucherBatch(input: {
  organizationId: string;
  photoboxId: string;
  expiresAt: Date;
  quantity: number;
  batchId?: string | null;
  metadata?: Prisma.InputJsonValue;
}): Promise<{ batchId: string; vouchers: CreatedVoucher[] }> {
  const quantity = Math.floor(input.quantity);
  if (quantity < 1 || quantity > 500) throw new VoucherAdminError("Generate between 1 and 500 vouchers.");
  const batchId = input.batchId?.trim() || randomUUID();
  const vouchers: CreatedVoucher[] = [];
  for (let i = 0; i < quantity; i++) {
    vouchers.push(
      await createVoucher({
        organizationId: input.organizationId,
        photoboxId: input.photoboxId,
        expiresAt: input.expiresAt,
        batchId,
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      }),
    );
  }
  return { batchId, vouchers };
}

export async function assignVoucher(input: {
  organizationId: string;
  voucherId: string;
  photoboxId: string;
}): Promise<void> {
  await expireDueVouchers({ organizationId: input.organizationId });
  await requirePhotoboxInOrg(input.organizationId, input.photoboxId);
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const voucher = await tx.voucher.findFirst({
      where: { id: input.voucherId, organizationId: input.organizationId },
    });
    if (!voucher) throw new VoucherAdminError("Voucher not found.");
    if (voucher.status === "REDEEMED") throw new VoucherAdminError("A redeemed voucher cannot be reassigned.");
    if (voucher.status !== "UNUSED") throw new VoucherAdminError("Only unused vouchers can be reassigned.");
    if (voucher.photoboxId === input.photoboxId) return;
    const previousPhotoboxId = voucher.photoboxId;
    const updated = await bumpVoucher(tx, voucher.id, { photobox: { connect: { id: input.photoboxId } } });
    await recordInventoryEvent(tx, { ...updated, photoboxId: previousPhotoboxId }, "REMOVE", previousPhotoboxId);
    await recordInventoryEvent(tx, updated, "UPSERT");
  });
}

export async function disableVoucher(input: { organizationId: string; voucherId: string }): Promise<void> {
  await expireDueVouchers({ organizationId: input.organizationId });
  const db = getPrisma();
  await db.$transaction(async (tx) => {
    const voucher = await tx.voucher.findFirst({
      where: { id: input.voucherId, organizationId: input.organizationId },
    });
    if (!voucher) throw new VoucherAdminError("Voucher not found.");
    if (voucher.status === "DISABLED") return;
    if (voucher.status !== "UNUSED") throw new VoucherAdminError("Only unused vouchers can be disabled.");
    const updated = await bumpVoucher(tx, voucher.id, { status: "DISABLED", disabledAt: new Date() });
    await recordInventoryEvent(tx, updated, "UPSERT");
  });
}

export type VoucherListFilters = {
  organizationId: string;
  photoboxId?: string;
  status?: VoucherStatus;
  from?: Date;
  to?: Date;
  take?: number;
};

export async function listVouchers(filters: VoucherListFilters) {
  await expireDueVouchers({
    organizationId: filters.organizationId,
    ...(filters.photoboxId ? { photoboxId: filters.photoboxId } : {}),
  });
  return getPrisma().voucher.findMany({
    where: {
      organizationId: filters.organizationId,
      ...(filters.photoboxId ? { photoboxId: filters.photoboxId } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.from || filters.to
        ? { createdAt: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lt: filters.to } : {}) } }
        : {}),
    },
    include: { photobox: { select: { id: true, name: true } } },
    orderBy: { createdAt: "desc" },
    take: filters.take ?? 200,
  });
}

export async function getVoucherDetail(organizationId: string, voucherId: string) {
  await expireDueVouchers({ organizationId });
  const voucher = await getPrisma().voucher.findFirst({
    where: { id: voucherId, organizationId },
    include: {
      photobox: { select: { id: true, name: true } },
      redemptions: {
        orderBy: { createdAt: "desc" },
        include: { guestSession: { select: { id: true, boothSessionId: true, status: true } } },
      },
    },
  });
  return voucher;
}

export type PhotoboxVoucherStats = {
  photoboxId: string;
  photoboxName: string;
  total: number;
  unused: number;
  redeemed: number;
  expired: number;
  disabled: number;
  pendingSync: number;
  redemptionRate: number;
};

export async function voucherStatsByPhotobox(organizationId: string): Promise<PhotoboxVoucherStats[]> {
  await expireDueVouchers({ organizationId });
  const db = getPrisma();
  const [boxes, grouped, pending] = await Promise.all([
    db.photobox.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.voucher.groupBy({
      by: ["photoboxId", "status"],
      where: { organizationId },
      _count: { _all: true },
    }),
    db.voucherRedemption.groupBy({
      by: ["photoboxId"],
      where: { organizationId, status: "PENDING_SYNC" },
      _count: { _all: true },
    }),
  ]);
  return boxes.map((box) => {
    const n = (status: VoucherStatus) =>
      grouped.find((row) => row.photoboxId === box.id && row.status === status)?._count._all ?? 0;
    const unused = n("UNUSED");
    const redeemed = n("REDEEMED");
    const expired = n("EXPIRED");
    const disabled = n("DISABLED");
    const total = unused + redeemed + expired + disabled;
    return {
      photoboxId: box.id,
      photoboxName: box.name,
      total,
      unused,
      redeemed,
      expired,
      disabled,
      pendingSync: pending.find((row) => row.photoboxId === box.id)?._count._all ?? 0,
      redemptionRate: total === 0 ? 0 : redeemed / total,
    };
  });
}

export function revealVoucherCode(voucher: Pick<Voucher, "codeEnc">): string {
  return openVoucherCode(voucher.codeEnc);
}

export async function relatedPrintEvents(photoboxId: string, boothSessionId: string | null) {
  if (!boothSessionId) return [];
  return getPrisma().deviceLog.findMany({
    where: { photoboxId, sessionId: boothSessionId, event: { in: ["print.succeeded", "print.failed"] } },
    orderBy: { at: "desc" },
    take: 20,
    select: { id: true, event: true, at: true, quantity: true, frameName: true, message: true },
  });
}

export async function fetchVoucherInventory(
  device: DeviceVoucherContext,
  query: { cursor?: string | undefined; limit?: number | undefined },
  now = new Date(),
): Promise<DeviceVoucherInventoryResponse> {
  await expireDueVouchers({ photoboxId: device.id }, now);
  const take = pageSize(query.limit);
  const cursor = decodeCursor(query.cursor);
  if (query.cursor && !cursor) throw new VoucherError(400, "BAD_REQUEST", "Invalid cursor");
  const rows = await getPrisma().voucher.findMany({
    where: {
      photoboxId: device.id,
      organizationId: device.organizationId,
      ...(cursor
        ? {
            OR: [{ createdAt: { gt: cursor.at } }, { createdAt: cursor.at, id: { gt: cursor.id } }],
          }
        : {}),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: take + 1,
  });
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  return {
    serverTime: now.toISOString(),
    vouchers: page.map((row) => toDeviceView(row, now)),
    nextCursor: rows.length > take && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

export async function fetchVoucherChanges(
  device: DeviceVoucherContext,
  query: { cursor?: string | undefined; limit?: number | undefined },
  now = new Date(),
): Promise<DeviceVoucherChangesResponse> {
  await expireDueVouchers({ photoboxId: device.id }, now);
  const take = pageSize(query.limit);
  const cursor = decodeCursor(query.cursor);
  if (query.cursor && !cursor) throw new VoucherError(400, "BAD_REQUEST", "Invalid cursor");
  const rows = await getPrisma().voucherInventoryEvent.findMany({
    where: {
      photoboxId: device.id,
      organizationId: device.organizationId,
      ...(cursor
        ? {
            OR: [{ createdAt: { gt: cursor.at } }, { createdAt: cursor.at, id: { gt: cursor.id } }],
          }
        : {}),
    },
    include: { voucher: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: take + 1,
  });
  const page = rows.slice(0, take);
  const last = page[page.length - 1];
  const changes: DeviceVoucherChange[] = page.map((event) => {
    const assignedHere = event.voucher.photoboxId === device.id;
    if (event.kind === "REMOVE" || !assignedHere) {
      return { kind: "REMOVE", voucherId: event.voucherId, voucher: null };
    }
    return { kind: "UPSERT", voucherId: event.voucherId, voucher: toDeviceView(event.voucher, now) };
  });
  return {
    serverTime: now.toISOString(),
    changes,
    nextCursor: rows.length > take && last ? encodeCursor(last.createdAt, last.id) : null,
  };
}

function redemptionTime(raw: string, now: Date): Date {
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) throw new VoucherError(400, "BAD_REQUEST", "redeemedAt: invalid");
  if (at.getTime() > now.getTime() + FUTURE_SKEW_MS) return now;
  return at;
}

async function resolveGuestSession(photoboxId: string, boothSessionId: string | undefined) {
  if (!boothSessionId) return { guestSessionId: null as string | null, boothSessionId: null as string | null };
  const session = await getPrisma().guestSession.findUnique({
    where: { photoboxId_boothSessionId: { photoboxId, boothSessionId } },
    select: { id: true },
  });
  return { guestSessionId: session?.id ?? null, boothSessionId };
}

function rejectReason(voucher: LockedVoucher, device: DeviceVoucherContext, redeemedAt: Date, source: "ONLINE" | "OFFLINE", now: Date): VoucherError | null {
  if (voucher.organizationId !== device.organizationId || voucher.photoboxId !== device.id) {
    return new VoucherError(409, "VOUCHER_WRONG_PHOTOBOX", "This voucher is assigned to another photobox.");
  }
  if (voucher.status === "DISABLED") return new VoucherError(409, "VOUCHER_DISABLED", "This voucher is disabled.");
  if (voucher.status === "REDEEMED") return new VoucherError(409, "VOUCHER_CONFLICT", "This voucher was already redeemed.");
  const expiredAtRedeem = voucher.expiresAt.getTime() <= redeemedAt.getTime();
  const expiredNow = voucher.status === "EXPIRED" || voucher.expiresAt.getTime() <= now.getTime();
  if (source === "OFFLINE") {
    if (expiredAtRedeem) return new VoucherError(409, "VOUCHER_EXPIRED", "This voucher is expired.");
    if (voucher.status !== "UNUSED" && voucher.status !== "EXPIRED") {
      return new VoucherError(409, "VOUCHER_ALREADY_REDEEMED", "This voucher cannot be redeemed.");
    }
    return null;
  }
  if (expiredNow || voucher.status === "EXPIRED") return new VoucherError(409, "VOUCHER_EXPIRED", "This voucher is expired.");
  if (voucher.status !== "UNUSED") return new VoucherError(409, "VOUCHER_ALREADY_REDEEMED", "This voucher cannot be redeemed.");
  return null;
}

export async function redeemVoucher(
  device: DeviceVoucherContext,
  input: VoucherRedemptionRequest,
  now = new Date(),
): Promise<DeviceVoucherRedemptionView> {
  const codeHash = hashVoucherCode(input.code);
  if (!codeHash) throw new VoucherError(400, "BAD_REQUEST", "code: invalid voucher code");
  const source = input.source ?? "ONLINE";
  const redeemedAt = redemptionTime(input.redeemedAt, now);
  const session = await resolveGuestSession(device.id, input.guestSessionId);
  const db = getPrisma();

  const existing = await db.voucherRedemption.findUnique({ where: { eventId: input.eventId } });
  if (existing) {
    if (existing.photoboxId !== device.id || existing.deviceId !== device.id) {
      throw new VoucherError(409, "VOUCHER_CONFLICT", "This redemption event id is already used.");
    }
    const replayed = replayError(existing);
    if (replayed) throw Object.assign(replayed, { redemption: toRedemptionView(existing) });
    return toRedemptionView(existing);
  }

  try {
    const result = await db.$transaction(async (tx) => {
      const replay = await tx.voucherRedemption.findUnique({ where: { eventId: input.eventId } });
      if (replay) {
        if (replay.photoboxId !== device.id) {
          throw new VoucherError(409, "VOUCHER_CONFLICT", "This redemption event id is already used.");
        }
        return { view: toRedemptionView(replay), error: replayError(replay) };
      }

      const locked = await tx.$queryRaw<LockedVoucher[]>`
        SELECT id, "organizationId", "photoboxId", status, "expiresAt", version
        FROM "Voucher"
        WHERE "codeHash" = ${codeHash}
        FOR UPDATE
      `;
      const raw = locked[0];
      if (!raw) throw new VoucherError(404, "VOUCHER_NOT_FOUND", "Voucher not found.");
      const voucher: LockedVoucher = { ...raw, expiresAt: new Date(raw.expiresAt) };

      const pending = await tx.voucherRedemption.create({
        data: {
          voucherId: voucher.id,
          organizationId: device.organizationId,
          photoboxId: device.id,
          deviceId: device.id,
          guestSessionId: session.guestSessionId,
          boothSessionId: session.boothSessionId,
          eventId: input.eventId,
          source,
          status: "PENDING_SYNC",
          redeemedAt,
        },
      });

      const rejection = rejectReason(voucher, device, redeemedAt, source, now);
      if (rejection) {
        const status = rejection.code === "VOUCHER_CONFLICT" || rejection.code === "VOUCHER_ALREADY_REDEEMED" ? "CONFLICT" : "REJECTED";
        const updated = await tx.voucherRedemption.update({
          where: { id: pending.id },
          data: { status, conflictReason: rejection.code },
        });
        return { view: toRedemptionView(updated), error: rejection };
      }

      const confirmed = await tx.voucher.updateMany({
        where: {
          id: voucher.id,
          photoboxId: device.id,
          status: { in: source === "OFFLINE" ? ["UNUSED", "EXPIRED"] : ["UNUSED"] },
        },
        data: { status: "REDEEMED", redeemedAt, version: { increment: 1 } },
      });
      if (confirmed.count !== 1) {
        const conflicted = await tx.voucherRedemption.update({
          where: { id: pending.id },
          data: { status: "CONFLICT", conflictReason: "VOUCHER_CONFLICT" },
        });
        return {
          view: toRedemptionView(conflicted),
          error: new VoucherError(409, "VOUCHER_CONFLICT", "This voucher was already redeemed."),
        };
      }

      const done = await tx.voucherRedemption.update({
        where: { id: pending.id },
        data: { status: "CONFIRMED", confirmedAt: now },
      });
      await recordInventoryEvent(tx, voucher, "UPSERT");
      return { view: toRedemptionView(done), error: null };
    });
    if (result.error) {
      throw Object.assign(result.error, { redemption: result.view });
    }
    return result.view;
  } catch (err) {
    if (err instanceof VoucherError) throw err;
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const replay = await db.voucherRedemption.findUnique({ where: { eventId: input.eventId } });
      if (replay && replay.photoboxId === device.id) {
        const replayed = replayError(replay);
        if (replayed) throw Object.assign(replayed, { redemption: toRedemptionView(replay) });
        return toRedemptionView(replay);
      }
      throw new VoucherError(409, "VOUCHER_CONFLICT", "This redemption event id is already used.");
    }
    throw err;
  }
}

function replayError(row: VoucherRedemption): VoucherError | null {
  if (row.status === "CONFIRMED" || row.status === "PENDING_SYNC") return null;
  const code = (row.conflictReason as VoucherError["code"] | null) ?? (row.status === "CONFLICT" ? "VOUCHER_CONFLICT" : "VOUCHER_ALREADY_REDEEMED");
  const status = code === "VOUCHER_NOT_FOUND" ? 404 : 409;
  return new VoucherError(status, code, row.status === "CONFLICT" ? "This voucher was already redeemed." : "This voucher cannot be redeemed.");
}

export async function getRedemptionResult(device: DeviceVoucherContext, eventId: string): Promise<DeviceVoucherRedemptionView> {
  const row = await getPrisma().voucherRedemption.findUnique({ where: { eventId } });
  if (!row || row.photoboxId !== device.id || row.organizationId !== device.organizationId) {
    throw new VoucherError(404, "NOT_FOUND", "Redemption not found.");
  }
  return toRedemptionView(row);
}

export function voucherErrorResponse(err: unknown): { status: number; code: VoucherError["code"]; message: string; redemption?: DeviceVoucherRedemptionView } | null {
  if (err instanceof VoucherError) {
    const redemption = (err as VoucherError & { redemption?: DeviceVoucherRedemptionView }).redemption;
    return { status: err.status, code: err.code, message: err.message, ...(redemption ? { redemption } : {}) };
  }
  return null;
}
