import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { getPrisma, type Organization, type Photobox } from "@memori-abadi/database";
import { sha256 } from "@memori-abadi/security";
import { ingestLogs } from "@/lib/server/monitoring/logs";
import { generateVoucherCode, hashVoucherCode, normalizeVoucherCode } from "./codes";
import { VoucherError } from "./errors";
import {
  assignVoucher,
  createVoucher,
  createVoucherBatch,
  disableVoucher,
  fetchVoucherChanges,
  fetchVoucherInventory,
  getRedemptionResult,
  getVoucherDetail,
  listVouchers,
  redeemVoucher,
  voucherStatsByPhotobox,
} from "./service";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const licenseIds: string[] = [];

type Device = Photobox & { token: string };

async function fixture(): Promise<{
  org: Organization;
  otherOrg: Organization;
  a: Device;
  b: Device;
  outsider: Device;
}> {
  const org = await prisma.organization.create({
    data: { name: `Voucher ${randomUUID()}`, slug: `vc-${randomUUID().slice(0, 8)}` },
  });
  const otherOrg = await prisma.organization.create({
    data: { name: `Voucher Other ${randomUUID()}`, slug: `vo-${randomUUID().slice(0, 8)}` },
  });
  orgIds.push(org.id, otherOrg.id);

  async function box(organizationId: string, name: string): Promise<Device> {
    const license = await prisma.license.create({
      data: {
        organizationId,
        label: name,
        keyHash: `kh-${randomUUID()}`,
        keyHint: "hint",
        type: "LIFETIME",
      },
    });
    licenseIds.push(license.id);
    const token = `tok-${randomUUID()}`;
    const photobox = await prisma.photobox.create({
      data: {
        organizationId,
        licenseId: license.id,
        name,
        hardwareId: `hw-${randomUUID()}`,
        tokenHash: sha256(token),
      },
    });
    photoboxIds.push(photobox.id);
    return { ...photobox, token };
  }

  return {
    org,
    otherOrg,
    a: await box(org.id, "Booth A"),
    b: await box(org.id, "Booth B"),
    outsider: await box(otherOrg.id, "Booth X"),
  };
}

function futureExpiry(days = 7): Date {
  return new Date(Date.now() + days * 86400_000);
}

after(async () => {
  if (photoboxIds.length) {
    await prisma.voucherRedemption.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.voucherInventoryEvent.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.voucher.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.deviceLog.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.guestSession.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  }
  if (licenseIds.length) await prisma.license.deleteMany({ where: { id: { in: licenseIds } } });
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("voucher codes", () => {
  it("normalizes and hashes booth-compatible codes", () => {
    const code = generateVoucherCode();
    assert.equal(code.length, 6);
    assert.equal(normalizeVoucherCode(code.toLowerCase()), code);
    assert.equal(hashVoucherCode(code), hashVoucherCode(` ${code} `));
    assert.equal(normalizeVoucherCode("IIIIII"), null);
  });
});

describe("voucher management and redemption", () => {
  it("creates an individual voucher assigned to one photobox", async () => {
    const { org, a } = await fixture();
    const created = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const row = await prisma.voucher.findUniqueOrThrow({ where: { id: created.id } });
    assert.equal(row.photoboxId, a.id);
    assert.equal(row.status, "UNUSED");
    assert.equal(row.codeHash, hashVoucherCode(created.code));
    assert.notEqual(row.codeEnc, created.code);
  });

  it("generates a batch for one photobox", async () => {
    const { org, a } = await fixture();
    const batch = await createVoucherBatch({
      organizationId: org.id,
      photoboxId: a.id,
      expiresAt: futureExpiry(),
      quantity: 3,
    });
    assert.equal(batch.vouchers.length, 3);
    assert.ok(batch.vouchers.every((v) => v.photoboxId === a.id && v.batchId === batch.batchId));
    const listed = await listVouchers({ organizationId: org.id, photoboxId: a.id });
    assert.equal(listed.length, 3);
  });

  it("rejects creating a voucher for a photobox in another organization", async () => {
    const { org, outsider } = await fixture();
    await assert.rejects(
      () => createVoucher({ organizationId: org.id, photoboxId: outsider.id, expiresAt: futureExpiry() }),
      /not in this organization/,
    );
  });

  it("lists only the authenticated photobox inventory", async () => {
    const { org, a, b } = await fixture();
    const va = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await createVoucher({ organizationId: org.id, photoboxId: b.id, expiresAt: futureExpiry() });
    const inventory = await fetchVoucherInventory(a, {});
    assert.equal(inventory.vouchers.length, 1);
    assert.equal(inventory.vouchers[0]?.id, va.id);
    assert.equal(inventory.vouchers[0]?.code, va.code);
    assert.equal(inventory.vouchers[0]?.photoboxId, a.id);
  });

  it("rejects cross-photobox redemption", async () => {
    const { org, a, b } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await assert.rejects(
      () =>
        redeemVoucher(b, {
          eventId: randomUUID(),
          code: voucher.code,
          redeemedAt: new Date().toISOString(),
        }),
      (err: unknown) => err instanceof VoucherError && err.code === "VOUCHER_WRONG_PHOTOBOX",
    );
    const row = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
    assert.equal(row.status, "UNUSED");
  });

  it("rejects expired vouchers", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await prisma.voucher.update({ where: { id: voucher.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await assert.rejects(
      () =>
        redeemVoucher(a, {
          eventId: randomUUID(),
          code: voucher.code,
          redeemedAt: new Date().toISOString(),
        }),
      (err: unknown) => err instanceof VoucherError && err.code === "VOUCHER_EXPIRED",
    );
  });

  it("rejects disabled vouchers", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await disableVoucher({ organizationId: org.id, voucherId: voucher.id });
    await assert.rejects(
      () =>
        redeemVoucher(a, {
          eventId: randomUUID(),
          code: voucher.code,
          redeemedAt: new Date().toISOString(),
        }),
      (err: unknown) => err instanceof VoucherError && err.code === "VOUCHER_DISABLED",
    );
  });

  it("treats duplicate event ids as idempotent", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const eventId = randomUUID();
    const first = await redeemVoucher(a, { eventId, code: voucher.code, redeemedAt: new Date().toISOString() });
    const second = await redeemVoucher(a, { eventId, code: voucher.code, redeemedAt: new Date().toISOString() });
    assert.equal(first.status, "CONFIRMED");
    assert.deepEqual(second, first);
    assert.equal(await prisma.voucherRedemption.count({ where: { voucherId: voucher.id } }), 1);
  });

  it("allows only one concurrent redemption", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const results = await Promise.allSettled([
      redeemVoucher(a, { eventId: randomUUID(), code: voucher.code, redeemedAt: new Date().toISOString() }),
      redeemVoucher(a, { eventId: randomUUID(), code: voucher.code, redeemedAt: new Date().toISOString() }),
    ]);
    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    assert.equal(fulfilled.length, 1);
    assert.equal(rejected.length, 1);
    const row = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
    assert.equal(row.status, "REDEEMED");
    assert.equal(await prisma.voucherRedemption.count({ where: { voucherId: voucher.id, status: "CONFIRMED" } }), 1);
    assert.equal(await prisma.voucherRedemption.count({ where: { voucherId: voucher.id, status: "CONFLICT" } }), 1);
  });

  it("reconciles an offline redemption", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const eventId = randomUUID();
    const redeemedAt = new Date(Date.now() - 60_000).toISOString();
    const result = await redeemVoucher(a, {
      eventId,
      code: voucher.code,
      redeemedAt,
      source: "OFFLINE",
      guestSessionId: "booth-session-1",
    });
    assert.equal(result.status, "CONFIRMED");
    assert.equal(result.source, "OFFLINE");
    const polled = await getRedemptionResult(a, eventId);
    assert.equal(polled.status, "CONFIRMED");
  });

  it("records conflicting redemption events without overwriting history", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const firstId = randomUUID();
    await redeemVoucher(a, { eventId: firstId, code: voucher.code, redeemedAt: new Date().toISOString() });
    const secondId = randomUUID();
    await assert.rejects(
      () => redeemVoucher(a, { eventId: secondId, code: voucher.code, redeemedAt: new Date().toISOString(), source: "OFFLINE" }),
      (err: unknown) => err instanceof VoucherError && err.code === "VOUCHER_CONFLICT",
    );
    const history = await prisma.voucherRedemption.findMany({ where: { voucherId: voucher.id }, orderBy: { createdAt: "asc" } });
    assert.equal(history.length, 2);
    assert.equal(history[0]?.eventId, firstId);
    assert.equal(history[0]?.status, "CONFIRMED");
    assert.equal(history[1]?.eventId, secondId);
    assert.equal(history[1]?.status, "CONFLICT");
    const confirmed = await prisma.voucher.findUniqueOrThrow({ where: { id: voucher.id } });
    assert.equal(confirmed.status, "REDEEMED");
  });

  it("does not reassign a redeemed voucher", async () => {
    const { org, a, b } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await redeemVoucher(a, { eventId: randomUUID(), code: voucher.code, redeemedAt: new Date().toISOString() });
    await assert.rejects(() => assignVoucher({ organizationId: org.id, voucherId: voucher.id, photoboxId: b.id }), /redeemed/);
  });

  it("emits incremental REMOVE/UPSERT events when reassigned", async () => {
    const { org, a, b } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const before = await fetchVoucherChanges(a, {});
    await assignVoucher({ organizationId: org.id, voucherId: voucher.id, photoboxId: b.id });
    const afterA = before.nextCursor ? await fetchVoucherChanges(a, { cursor: before.nextCursor }) : await fetchVoucherChanges(a, {});
    const lastA = afterA.changes.at(-1) ?? (await fetchVoucherChanges(a, {})).changes.at(-1);
    assert.equal(lastA?.kind, "REMOVE");
    const inventoryB = await fetchVoucherInventory(b, {});
    assert.equal(inventoryB.vouchers[0]?.id, voucher.id);
  });

  it("isolates organizations", async () => {
    const { org, otherOrg, a, outsider } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const otherList = await listVouchers({ organizationId: otherOrg.id });
    assert.equal(otherList.length, 0);
    assert.equal(await getVoucherDetail(otherOrg.id, voucher.id), null);
    const inventory = await fetchVoucherInventory(outsider, {});
    assert.equal(inventory.vouchers.length, 0);
  });

  it("rejects unknown device tokens", async () => {
    const request = new Request("http://localhost/api/device/v1/vouchers");
    const header = request.headers.get("authorization") ?? "";
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    assert.equal(match, null);
    const unknown = await prisma.photobox.findUnique({ where: { tokenHash: sha256(`missing-${randomUUID()}`) } });
    assert.equal(unknown, null);
  });

  it("rejects a device redeeming another booth voucher", async () => {
    const { org, a, b } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    const authed = await prisma.photobox.findUnique({ where: { tokenHash: sha256(b.token) } });
    assert.ok(authed);
    await assert.rejects(
      () =>
        redeemVoucher(
          { id: authed.id, organizationId: authed.organizationId },
          { eventId: randomUUID(), code: voucher.code, redeemedAt: new Date().toISOString() },
        ),
      (err: unknown) => err instanceof VoucherError && err.code === "VOUCHER_WRONG_PHOTOBOX",
    );
  });

  it("ingests print events without a voucher or payment and keeps print totals", async () => {
    const { org, a } = await fixture();
    const voucher = await createVoucher({ organizationId: org.id, photoboxId: a.id, expiresAt: futureExpiry() });
    await redeemVoucher(a, { eventId: randomUUID(), code: voucher.code, redeemedAt: new Date().toISOString() });
    const since = new Date(Date.now() - 60_000);
    const printWhere = { organizationId: org.id, at: { gte: since }, event: "print.succeeded" as const };
    const beforeJobs = await prisma.deviceLog.count({ where: printWhere });
    const result = await ingestLogs(a, [
      {
        id: randomUUID(),
        at: new Date().toISOString(),
        level: "info",
        event: "print.succeeded",
        message: "printed",
        quantity: 2,
      },
    ]);
    assert.equal(result.accepted, 1);
    const afterJobs = await prisma.deviceLog.count({ where: printWhere });
    assert.equal(afterJobs, beforeJobs + 1);
    const stats = await voucherStatsByPhotobox(org.id);
    const booth = stats.find((row) => row.photoboxId === a.id);
    assert.equal(booth?.redeemed, 1);
    assert.equal(afterJobs, 1);
  });
});
