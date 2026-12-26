import { randomUUID } from "node:crypto";
import { randomToken, sha256 } from "@memori-abadi/security";
import { getPrisma } from "./client";
import type {
  DeliveryGrant,
  GuestDeliveryStatus,
  GuestSession,
  GuestSessionStatus,
  SessionPhoto,
  SessionPhotoKind,
} from "./generated/prisma/client";

/** Default digital delivery retention. Cleanup jobs are a later phase. */
export const GUEST_PHOTO_RETENTION_HOURS = 48;

export const ALLOWED_SESSION_PHOTO_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedSessionPhotoContentType = (typeof ALLOWED_SESSION_PHOTO_CONTENT_TYPES)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SHA256_HEX = /^[a-f0-9]{64}$/;
const OBJECT_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._/-]{0,510}[A-Za-z0-9]$/;

export class GuestSessionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GuestSessionError";
  }
}

export function guestSessionExpiresAt(now = new Date(), hours = GUEST_PHOTO_RETENTION_HOURS): Date {
  return new Date(now.getTime() + hours * 60 * 60 * 1000);
}

function assertBoothSessionId(value: string): string {
  const id = value.trim();
  if (id.length < 8 || id.length > 64) {
    throw new GuestSessionError("boothSessionId must be 8–64 characters");
  }
  if (!/^[A-Za-z0-9._:-]+$/.test(id)) {
    throw new GuestSessionError("boothSessionId has invalid characters");
  }
  return id;
}

function assertOptionalEmail(value: string | null | undefined): string | null {
  if (value === undefined || value === null || value.trim() === "") return null;
  const email = value.trim().toLowerCase();
  if (email.length > 320 || !EMAIL_PATTERN.test(email)) {
    throw new GuestSessionError("customerEmail is invalid");
  }
  return email;
}

function assertObjectKey(raw: string): string {
  const key = raw.trim();
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("//") || !OBJECT_KEY_PATTERN.test(key)) {
    throw new GuestSessionError("objectKey is invalid");
  }
  return key;
}

function assertContentType(contentType: string): AllowedSessionPhotoContentType {
  const type = contentType.trim().toLowerCase();
  if (!(ALLOWED_SESSION_PHOTO_CONTENT_TYPES as readonly string[]).includes(type)) {
    throw new GuestSessionError("Unsupported photo content type");
  }
  return type as AllowedSessionPhotoContentType;
}

function assertSha256(value: string): string {
  const hash = value.trim().toLowerCase();
  if (!SHA256_HEX.test(hash)) throw new GuestSessionError("sha256 must be 64 lowercase hex characters");
  return hash;
}

function assertSequence(sequence: number): number {
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 100) {
    throw new GuestSessionError("sequence must be an integer from 1 to 100");
  }
  return sequence;
}

function assertByteSize(byteSize: number): number {
  if (!Number.isInteger(byteSize) || byteSize <= 0 || byteSize > 50 * 1024 * 1024) {
    throw new GuestSessionError("byteSize is out of range");
  }
  return byteSize;
}

export type CreateGuestSessionInput = {
  /** Authenticated photobox id — organization is loaded from this row. */
  photoboxId: string;
  boothSessionId: string;
  customerEmail?: string | null;
  paymentId?: string | null;
  status?: GuestSessionStatus;
  deliveryStatus?: GuestDeliveryStatus;
  now?: Date;
  retentionHours?: number;
};

/**
 * Create a guest session scoped to the photobox's organization.
 * Never accepts a client-supplied organizationId.
 */
export async function createGuestSession(input: CreateGuestSessionInput): Promise<GuestSession> {
  const db = getPrisma();
  const boothSessionId = assertBoothSessionId(input.boothSessionId);
  const customerEmail = assertOptionalEmail(input.customerEmail);
  const now = input.now ?? new Date();
  const expiresAt = guestSessionExpiresAt(now, input.retentionHours ?? GUEST_PHOTO_RETENTION_HOURS);

  const photobox = await db.photobox.findUnique({
    where: { id: input.photoboxId },
    select: { id: true, organizationId: true },
  });
  if (!photobox) throw new GuestSessionError("Photobox not found");

  let paymentId: string | null = null;
  if (input.paymentId) {
    const payment = await db.payment.findUnique({
      where: { id: input.paymentId },
      select: { id: true, organizationId: true, photoboxId: true },
    });
    if (!payment) throw new GuestSessionError("Payment not found");
    if (payment.organizationId !== photobox.organizationId || payment.photoboxId !== photobox.id) {
      throw new GuestSessionError("Payment does not belong to this photobox");
    }
    paymentId = payment.id;
  }

  return db.guestSession.create({
    data: {
      id: randomUUID(),
      organizationId: photobox.organizationId,
      photoboxId: photobox.id,
      boothSessionId,
      paymentId,
      customerEmail,
      status: input.status ?? "OPEN",
      deliveryStatus: input.deliveryStatus ?? "PENDING",
      expiresAt,
    },
  });
}

export type AttachGuestSessionPaymentInput = {
  guestSessionId: string;
  paymentId: string;
};

/** Link a payment that already belongs to the same org + photobox. */
export async function attachGuestSessionPayment(input: AttachGuestSessionPaymentInput): Promise<GuestSession> {
  const db = getPrisma();
  const session = await db.guestSession.findUnique({
    where: { id: input.guestSessionId },
    select: { id: true, organizationId: true, photoboxId: true },
  });
  if (!session) throw new GuestSessionError("Guest session not found");

  const payment = await db.payment.findUnique({
    where: { id: input.paymentId },
    select: {
      id: true,
      organizationId: true,
      photoboxId: true,
      amount: true,
      capturePrice: true,
      printPrice: true,
      printQuantity: true,
      pricingCurrency: true,
    },
  });
  if (!payment) throw new GuestSessionError("Payment not found");
  if (payment.organizationId !== session.organizationId || payment.photoboxId !== session.photoboxId) {
    throw new GuestSessionError("Payment does not belong to this photobox");
  }

  return db.guestSession.update({
    where: { id: session.id },
    data: {
      paymentId: payment.id,
      ...(payment.capturePrice != null
        ? {
            capturePrice: payment.capturePrice,
            printPrice: payment.printPrice,
            printQuantity: payment.printQuantity,
            totalAmount: payment.amount,
            pricingCurrency: payment.pricingCurrency,
          }
        : {}),
    },
  });
}

export type AddSessionPhotoInput = {
  guestSessionId: string;
  kind: SessionPhotoKind;
  objectKey: string;
  contentType: string;
  byteSize: number;
  sha256: string;
  sequence: number;
};

/** Persist photo object metadata only. Rejects incompatible content types. */
export async function addSessionPhoto(input: AddSessionPhotoInput): Promise<SessionPhoto> {
  const db = getPrisma();
  const session = await db.guestSession.findUnique({
    where: { id: input.guestSessionId },
    select: { id: true },
  });
  if (!session) throw new GuestSessionError("Guest session not found");

  return db.sessionPhoto.create({
    data: {
      id: randomUUID(),
      guestSessionId: session.id,
      kind: input.kind,
      objectKey: assertObjectKey(input.objectKey),
      contentType: assertContentType(input.contentType),
      byteSize: assertByteSize(input.byteSize),
      sha256: assertSha256(input.sha256),
      sequence: assertSequence(input.sequence),
    },
  });
}

export type CreateDeliveryGrantInput = {
  guestSessionId: string;
  /** Raw token. Only its SHA-256 is stored. */
  rawToken: string;
  expiresAt?: Date;
  now?: Date;
};

/**
 * Create a delivery grant. Returns the grant row (hash only) and never echoes the raw token
 * in logs — callers must handle the raw token out-of-band.
 */
export async function createDeliveryGrant(input: CreateDeliveryGrantInput): Promise<DeliveryGrant> {
  const raw = input.rawToken.trim();
  if (raw.length < 32 || raw.length > 256) {
    throw new GuestSessionError("Delivery token must be 32–256 characters");
  }
  const db = getPrisma();
  const session = await db.guestSession.findUnique({
    where: { id: input.guestSessionId },
    select: { id: true, expiresAt: true },
  });
  if (!session) throw new GuestSessionError("Guest session not found");

  const now = input.now ?? new Date();
  const expiresAt = input.expiresAt ?? session.expiresAt;
  if (expiresAt.getTime() <= now.getTime()) {
    throw new GuestSessionError("Delivery grant expiry must be in the future");
  }

  return db.deliveryGrant.create({
    data: {
      id: randomUUID(),
      guestSessionId: session.id,
      tokenHash: sha256(raw),
      expiresAt,
    },
  });
}

export function isDeliveryGrantActive(
  grant: Pick<DeliveryGrant, "expiresAt" | "revokedAt">,
  now = new Date(),
): boolean {
  if (grant.revokedAt) return false;
  return grant.expiresAt.getTime() > now.getTime();
}

export type IssueDeliveryGrantInput = {
  guestSessionId: string;
  /**
   * When true, revoke any currently active grants for this session and issue a new token.
   * When false (default), refuse if an active grant already exists.
   */
  rotate?: boolean;
  expiresAt?: Date;
  now?: Date;
  /** Override token generator (tests). Default: 32-byte URL-safe randomToken. */
  createRawToken?: () => string;
};

export type IssuedDeliveryGrant = {
  grant: DeliveryGrant;
  /** Raw token — returned once for out-of-band delivery. Never log. */
  rawToken: string;
};

/**
 * Issue a customer gallery grant. Stores only SHA-256(rawToken).
 * Prevents duplicate active grants unless `rotate` is set.
 */
export async function issueDeliveryGrant(input: IssueDeliveryGrantInput): Promise<IssuedDeliveryGrant> {
  const db = getPrisma();
  const now = input.now ?? new Date();
  const session = await db.guestSession.findUnique({
    where: { id: input.guestSessionId },
    select: { id: true, expiresAt: true, status: true },
  });
  if (!session) throw new GuestSessionError("Guest session not found");

  const active = await db.deliveryGrant.findMany({
    where: {
      guestSessionId: session.id,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  if (active.length > 0 && !input.rotate) {
    throw new GuestSessionError("Active delivery grant already exists");
  }

  if (input.rotate && active.length > 0) {
    await db.deliveryGrant.updateMany({
      where: { id: { in: active.map((g) => g.id) } },
      data: { revokedAt: now },
    });
  }

  const rawToken = (input.createRawToken ?? (() => randomToken(32)))().trim();
  const grant = await createDeliveryGrant({
    guestSessionId: session.id,
    rawToken,
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    now,
  });
  return { grant, rawToken };
}

export type RevokeDeliveryGrantInput = {
  grantId: string;
  now?: Date;
};

export async function revokeDeliveryGrant(input: RevokeDeliveryGrantInput): Promise<DeliveryGrant> {
  const db = getPrisma();
  const now = input.now ?? new Date();
  const grant = await db.deliveryGrant.findUnique({ where: { id: input.grantId } });
  if (!grant) throw new GuestSessionError("Delivery grant not found");
  if (grant.revokedAt) return grant;
  return db.deliveryGrant.update({
    where: { id: grant.id },
    data: { revokedAt: now },
  });
}

/** Hash a raw gallery token the same way grants are stored. */
export function hashDeliveryToken(rawToken: string): string {
  return sha256(rawToken.trim());
}

export async function findDeliveryGrantByRawToken(rawToken: string): Promise<DeliveryGrant | null> {
  const token = rawToken.trim();
  if (token.length < 32 || token.length > 256) return null;
  return getPrisma().deliveryGrant.findUnique({
    where: { tokenHash: hashDeliveryToken(token) },
  });
}

/**
 * Atomically increment accessCount and set lastAccessedAt.
 * Use for customer gallery views / downloads — not health checks.
 */
export async function recordDeliveryGrantAccess(
  grantId: string,
  now = new Date(),
): Promise<DeliveryGrant | null> {
  const updated = await getPrisma().deliveryGrant.updateMany({
    where: { id: grantId },
    data: {
      accessCount: { increment: 1 },
      lastAccessedAt: now,
    },
  });
  if (updated.count === 0) return null;
  return getPrisma().deliveryGrant.findUnique({ where: { id: grantId } });
}

export function isGuestSessionAcceptingUploads(
  session: Pick<GuestSession, "status" | "expiresAt">,
  now = new Date(),
): boolean {
  if (session.status === "COMPLETED" || session.status === "CANCELLED" || session.status === "EXPIRED") {
    return false;
  }
  return session.expiresAt.getTime() > now.getTime();
}

export type RequiredSessionPhoto = {
  kind: SessionPhotoKind;
  sequence: number;
};

export type CompleteGuestSessionInput = {
  guestSessionId: string;
  /** Must match the session's photobox — never trust a client org/box id alone. */
  photoboxId: string;
  /**
   * Explicit required verified photos. When omitted, at least one ORIGINAL is required.
   * Sequence conflicts / missing rows fail the completion.
   */
  required?: RequiredSessionPhoto[];
  now?: Date;
};

/**
 * Mark a guest session COMPLETED only when required verified photos exist
 * and no non-expired AUTHORIZED uploads are still pending.
 */
export async function completeGuestSession(input: CompleteGuestSessionInput): Promise<GuestSession> {
  const db = getPrisma();
  const now = input.now ?? new Date();
  const session = await db.guestSession.findUnique({
    where: { id: input.guestSessionId },
    include: {
      photos: { select: { kind: true, sequence: true } },
      uploadAuthorizations: {
        where: { status: "AUTHORIZED" },
        select: { id: true, expiresAt: true },
      },
    },
  });
  if (!session) throw new GuestSessionError("Guest session not found");
  if (session.photoboxId !== input.photoboxId) {
    throw new GuestSessionError("Guest session does not belong to this photobox");
  }
  if (session.status === "COMPLETED") return session;
  if (session.status === "CANCELLED" || session.status === "EXPIRED") {
    throw new GuestSessionError("Guest session is closed");
  }
  if (session.expiresAt.getTime() <= now.getTime()) {
    throw new GuestSessionError("Guest session has expired");
  }

  const pending = session.uploadAuthorizations.filter((a) => a.expiresAt.getTime() > now.getTime());
  if (pending.length > 0) {
    throw new GuestSessionError("Guest session has pending uploads");
  }

  const required =
    input.required && input.required.length > 0
      ? input.required.map((r) => ({ kind: r.kind, sequence: assertSequence(r.sequence) }))
      : null;

  if (required) {
    for (const need of required) {
      const found = session.photos.some((p) => p.kind === need.kind && p.sequence === need.sequence);
      if (!found) {
        throw new GuestSessionError(`Required photo missing: ${need.kind}#${need.sequence}`);
      }
    }
  } else {
    const hasOriginal = session.photos.some((p) => p.kind === "ORIGINAL");
    if (!hasOriginal) {
      throw new GuestSessionError("At least one verified ORIGINAL photo is required");
    }
  }

  return db.guestSession.update({
    where: { id: session.id },
    data: {
      status: "COMPLETED",
      completedAt: now,
      deliveryStatus: session.deliveryStatus === "PENDING" ? "READY" : session.deliveryStatus,
    },
  });
}
