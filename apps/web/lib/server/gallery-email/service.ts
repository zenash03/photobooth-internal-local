import { randomUUID } from "node:crypto";
import {
  getPrisma,
  isDeliveryGrantActive,
  issueDeliveryGrant,
  type GalleryEmailDelivery,
  type GuestSession,
} from "@memori-abadi/database";
import { decryptSecret, encryptSecret, parseSecretsKey } from "@memori-abadi/security";
import type { MailMessage, MailResult } from "@/lib/server/mail";
import { sendMail } from "@/lib/server/mail";
import { galleryUrlForToken, publicAppBaseUrl } from "./public-url";
import { buildGalleryDeliveryEmail } from "./template";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ATTEMPTS = 5;
const PROCESSING_LEASE_MS = 2 * 60 * 1000;
/** Backoff after failed attempts (index = attemptCount after increment). */
const BACKOFF_MS = [
  60_000,
  5 * 60_000,
  15 * 60_000,
  60 * 60_000,
  6 * 60 * 60_000,
] as const;

export type GalleryEmailDeps = {
  send?: (message: MailMessage) => Promise<MailResult>;
  now?: () => Date;
  secretsKey?: Buffer;
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
};

function nowOf(deps?: GalleryEmailDeps): Date {
  return deps?.now?.() ?? new Date();
}

function secretsKeyOf(deps?: GalleryEmailDeps): Buffer {
  if (deps?.secretsKey) return deps.secretsKey;
  const raw = (deps?.env ?? process.env)["SECRETS_KEY"]?.trim();
  if (!raw) throw new Error("SECRETS_KEY is not set");
  return parseSecretsKey(raw);
}

function mailOf(deps?: GalleryEmailDeps) {
  return deps?.send ?? sendMail;
}

function normalizeEmail(value: string | null | undefined): string | null {
  if (!value) return null;
  const email = value.trim().toLowerCase();
  if (!email || email.length > 320 || !EMAIL_PATTERN.test(email)) return null;
  return email;
}

function nextBackoffMs(attemptCount: number): number {
  const idx = Math.min(Math.max(attemptCount - 1, 0), BACKOFF_MS.length - 1);
  return BACKOFF_MS[idx]!;
}

function redactError(message: string): string {
  // Never persist URLs or long tokens in lastError.
  return message.replace(/https?:\/\/\S+/gi, "[redacted-url]").slice(0, 500);
}

export type EnqueueGalleryEmailResult =
  | { outcome: "enqueued" | "already_accepted" | "already_pending" | "skipped"; deliveryId: string | null; reason?: string };

/**
 * After a guest session is COMPLETED, ensure a delivery grant + outbox row exist.
 * Idempotent across completion retries. Does not rotate grants on mail failure.
 */
export async function enqueueGalleryEmailDelivery(
  guestSessionId: string,
  deps?: GalleryEmailDeps,
): Promise<EnqueueGalleryEmailResult> {
  const db = getPrisma();
  const now = nowOf(deps);

  const session = await db.guestSession.findUnique({
    where: { id: guestSessionId },
    include: {
      photos: { select: { id: true } },
      galleryEmailDelivery: true,
    },
  });
  if (!session) return { outcome: "skipped", deliveryId: null, reason: "session_not_found" };
  if (session.status !== "COMPLETED") {
    return { outcome: "skipped", deliveryId: null, reason: "session_not_completed" };
  }
  if (session.photos.length === 0) {
    return { outcome: "skipped", deliveryId: null, reason: "no_photos" };
  }
  if (session.expiresAt.getTime() <= now.getTime()) {
    return { outcome: "skipped", deliveryId: null, reason: "session_expired" };
  }

  const existing = session.galleryEmailDelivery;
  if (existing?.status === "ACCEPTED") {
    return { outcome: "already_accepted", deliveryId: existing.id };
  }
  if (existing && (existing.status === "PENDING" || existing.status === "PROCESSING" || existing.status === "FAILED")) {
    return {
      outcome: "already_pending",
      deliveryId: existing.id,
      ...(existing.status === "FAILED" ? { reason: "failed_awaiting_manual_resend" } : {}),
    };
  }

  const email = normalizeEmail(session.customerEmail);
  if (!email) {
    return { outcome: "skipped", deliveryId: null, reason: "missing_or_invalid_email" };
  }

  // Ensure PUBLIC_BASE_URL is configured before issuing a grant we cannot email.
  try {
    publicAppBaseUrl(deps?.env ?? process.env);
  } catch {
    return { outcome: "skipped", deliveryId: null, reason: "public_base_url_missing" };
  }

  let key: Buffer;
  try {
    key = secretsKeyOf(deps);
  } catch {
    return { outcome: "skipped", deliveryId: null, reason: "secrets_key_missing" };
  }

  const activeGrant = await db.deliveryGrant.findFirst({
    where: {
      guestSessionId: session.id,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  let grantId: string;
  let rawToken: string;
  if (activeGrant && existing?.deliveryGrantId === activeGrant.id && existing.rawTokenEnc) {
    grantId = activeGrant.id;
    rawToken = decryptSecret(existing.rawTokenEnc, key);
  } else if (activeGrant && !existing) {
    // Grant exists without outbox (e.g. manual issue). Rotate once to obtain a deliverable token.
    const issued = await issueDeliveryGrant({ guestSessionId: session.id, rotate: true, now });
    grantId = issued.grant.id;
    rawToken = issued.rawToken;
  } else if (!activeGrant) {
    const issued = await issueDeliveryGrant({ guestSessionId: session.id, now });
    grantId = issued.grant.id;
    rawToken = issued.rawToken;
  } else {
    // Cancelled outbox with an active grant — rotate for a fresh deliverable token.
    const issued = await issueDeliveryGrant({ guestSessionId: session.id, rotate: true, now });
    grantId = issued.grant.id;
    rawToken = issued.rawToken;
  }

  const rawTokenEnc = encryptSecret(rawToken, key);

  if (existing?.status === "CANCELLED") {
    const updated = await db.galleryEmailDelivery.update({
      where: { id: existing.id },
      data: {
        deliveryGrantId: grantId,
        recipientEmail: email,
        rawTokenEnc,
        status: "PENDING",
        attemptCount: 0,
        maxAttempts: MAX_ATTEMPTS,
        nextAttemptAt: now,
        lastAttemptAt: null,
        lastError: null,
        providerMessageId: null,
        acceptedAt: null,
        processingUntil: null,
      },
    });
    return { outcome: "enqueued", deliveryId: updated.id };
  }

  const created = await db.galleryEmailDelivery.create({
    data: {
      id: randomUUID(),
      guestSessionId: session.id,
      organizationId: session.organizationId,
      deliveryGrantId: grantId,
      recipientEmail: email,
      rawTokenEnc,
      status: "PENDING",
      maxAttempts: MAX_ATTEMPTS,
      nextAttemptAt: now,
    },
  });

  return { outcome: "enqueued", deliveryId: created.id };
}

/**
 * Claim and attempt to send one outbox row. Safe under concurrent workers via PROCESSING lease.
 */
export async function processGalleryEmailDelivery(
  deliveryId: string,
  deps?: GalleryEmailDeps,
): Promise<{ outcome: "accepted" | "retry" | "failed" | "skipped"; deliveryId: string }> {
  const db = getPrisma();
  const now = nowOf(deps);
  const leaseUntil = new Date(now.getTime() + PROCESSING_LEASE_MS);

  const claimed = await db.galleryEmailDelivery.updateMany({
    where: {
      id: deliveryId,
      OR: [
        { status: "PENDING", nextAttemptAt: { lte: now } },
        { status: "PROCESSING", processingUntil: { lt: now } },
      ],
    },
    data: {
      status: "PROCESSING",
      processingUntil: leaseUntil,
      lastAttemptAt: now,
    },
  });
  if (claimed.count !== 1) {
    return { outcome: "skipped", deliveryId };
  }

  const row = await db.galleryEmailDelivery.findUnique({
    where: { id: deliveryId },
    include: {
      guestSession: true,
      deliveryGrant: true,
    },
  });
  if (!row || !row.rawTokenEnc) {
    await markFailed(db, deliveryId, now, "missing encrypted token");
    return { outcome: "failed", deliveryId };
  }

  const session = row.guestSession;
  if (
    session.status !== "COMPLETED" ||
    session.expiresAt.getTime() <= now.getTime() ||
    !isDeliveryGrantActive(row.deliveryGrant, now)
  ) {
    await db.galleryEmailDelivery.update({
      where: { id: deliveryId },
      data: {
        status: "CANCELLED",
        rawTokenEnc: null,
        processingUntil: null,
        lastError: redactError("session_or_grant_unavailable"),
      },
    });
    if (session.expiresAt.getTime() <= now.getTime() && session.deliveryStatus !== "EXPIRED") {
      await db.guestSession.update({
        where: { id: session.id },
        data: { deliveryStatus: "EXPIRED" },
      });
    }
    return { outcome: "skipped", deliveryId };
  }

  let rawToken: string;
  let galleryUrl: string;
  try {
    rawToken = decryptSecret(row.rawTokenEnc, secretsKeyOf(deps));
    galleryUrl = galleryUrlForToken(rawToken, deps?.env ?? process.env);
  } catch (err) {
    await markFailed(db, deliveryId, now, err instanceof Error ? err.message : "token decrypt failed");
    // Token decrypt failure is an outbox problem; keep session READY so an active grant still works.
    if (session.deliveryStatus === "PENDING") {
      await db.guestSession.update({
        where: { id: session.id },
        data: { deliveryStatus: "READY" },
      });
    }
    return { outcome: "failed", deliveryId };
  }

  const message = buildGalleryDeliveryEmail({
    recipientEmail: row.recipientEmail,
    galleryUrl,
    expiresAt: row.deliveryGrant.expiresAt,
  });

  const result = await mailOf(deps)(message);
  const attemptCount = row.attemptCount + 1;

  if (result.ok) {
    await db.galleryEmailDelivery.update({
      where: { id: deliveryId },
      data: {
        status: "ACCEPTED",
        attemptCount,
        acceptedAt: now,
        providerMessageId: result.providerMessageId,
        rawTokenEnc: null,
        processingUntil: null,
        lastError: null,
        nextAttemptAt: now,
      },
    });
    await db.guestSession.update({
      where: { id: session.id },
      data: { deliveryStatus: "SENT" },
    });
    return { outcome: "accepted", deliveryId };
  }

  if (!result.retryable || attemptCount >= row.maxAttempts) {
    await db.galleryEmailDelivery.update({
      where: { id: deliveryId },
      data: {
        status: "FAILED",
        attemptCount,
        // Keep encrypted token so the grant URL remains recoverable for QR / resend.
        processingUntil: null,
        lastError: redactError(result.error),
        nextAttemptAt: now,
      },
    });
    // Do not mark the session FAILED — email is best-effort; gallery grant stays usable (READY).
    if (session.deliveryStatus === "PENDING") {
      await db.guestSession.update({
        where: { id: session.id },
        data: { deliveryStatus: "READY" },
      });
    }
    return { outcome: "failed", deliveryId };
  }

  await db.galleryEmailDelivery.update({
    where: { id: deliveryId },
    data: {
      status: "PENDING",
      attemptCount,
      processingUntil: null,
      lastError: redactError(result.error),
      nextAttemptAt: new Date(now.getTime() + nextBackoffMs(attemptCount)),
      // Keep rawTokenEnc for retry — do not rotate the grant.
    },
  });
  return { outcome: "retry", deliveryId };
}

async function markFailed(
  db: ReturnType<typeof getPrisma>,
  deliveryId: string,
  now: Date,
  error: string,
): Promise<void> {
  await db.galleryEmailDelivery.update({
    where: { id: deliveryId },
    data: {
      status: "FAILED",
      rawTokenEnc: null,
      processingUntil: null,
      lastError: redactError(error),
      lastAttemptAt: now,
      nextAttemptAt: now,
    },
  });
}

export type FinalizeSessionDeliveryResult = {
  galleryUrl: string | null;
  email: EnqueueGalleryEmailResult;
};

/**
 * Ensure a delivery grant exists (for gallery QR even without email), mark READY,
 * then enqueue/send email when a customer email is present.
 * Returns galleryUrl when PUBLIC_BASE_URL and SECRETS_KEY allow forming one. Never throws.
 */
export async function finalizeSessionDelivery(
  guestSessionId: string,
  deps?: GalleryEmailDeps,
): Promise<FinalizeSessionDeliveryResult> {
  const emptyEmail: EnqueueGalleryEmailResult = {
    outcome: "skipped",
    deliveryId: null,
    reason: "not_attempted",
  };
  try {
    const galleryUrl = await ensureGalleryGrantUrl(guestSessionId, deps);
    const email = await scheduleGalleryEmailAfterCompletion(guestSessionId, deps);
    // Re-resolve URL after email path (may have issued/rotated a grant with encrypted token).
    const refreshed = galleryUrl ?? (await ensureGalleryGrantUrl(guestSessionId, deps));
    return { galleryUrl: refreshed, email };
  } catch (err) {
    console.error(
      "[gallery-email] finalize failed",
      err instanceof Error ? err.message : "unknown",
    );
    return { galleryUrl: null, email: emptyEmail };
  }
}

/**
 * Issue or recover an active delivery grant and return the customer gallery URL.
 * Works without customer email (booth QR). Requires PUBLIC_BASE_URL + SECRETS_KEY.
 */
export async function ensureGalleryGrantUrl(
  guestSessionId: string,
  deps?: GalleryEmailDeps,
): Promise<string | null> {
  const db = getPrisma();
  const now = nowOf(deps);

  const session = await db.guestSession.findUnique({
    where: { id: guestSessionId },
    include: {
      photos: { select: { id: true } },
      galleryEmailDelivery: true,
    },
  });
  if (!session || session.status !== "COMPLETED") return null;
  if (session.photos.length === 0) return null;
  if (session.expiresAt.getTime() <= now.getTime()) return null;

  let baseUrl: string;
  try {
    baseUrl = publicAppBaseUrl(deps?.env ?? process.env);
  } catch {
    console.error("[gallery-email] PUBLIC_BASE_URL missing; cannot form gallery URL");
    return null;
  }

  let key: Buffer;
  try {
    key = secretsKeyOf(deps);
  } catch {
    console.error("[gallery-email] SECRETS_KEY missing; cannot issue gallery grant");
    return null;
  }

  const existing = session.galleryEmailDelivery;
  const activeGrant = await db.deliveryGrant.findFirst({
    where: {
      guestSessionId: session.id,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
  });

  let rawToken: string | null = null;

  if (existing?.rawTokenEnc) {
    try {
      rawToken = decryptSecret(existing.rawTokenEnc, key);
    } catch {
      rawToken = null;
    }
  }

  if (!rawToken) {
    if (existing?.status === "ACCEPTED" && activeGrant) {
      // Email already delivered; do not rotate (would invalidate the mailed link).
      // Booth should have persisted galleryUrl from the first completion response.
      return null;
    }
    const issued = await issueDeliveryGrant({
      guestSessionId: session.id,
      rotate: Boolean(activeGrant),
      now,
    });
    rawToken = issued.rawToken;

    // Persist encrypted token on a pending outbox row when email exists so completion
    // retries and email send can reuse the same grant URL.
    const email = normalizeEmail(session.customerEmail);
    if (email && (!existing || existing.status === "CANCELLED" || existing.status === "FAILED")) {
      const rawTokenEnc = encryptSecret(rawToken, key);
      if (existing && (existing.status === "CANCELLED" || existing.status === "FAILED")) {
        await db.galleryEmailDelivery.update({
          where: { id: existing.id },
          data: {
            deliveryGrantId: issued.grant.id,
            recipientEmail: email,
            rawTokenEnc,
            status: "PENDING",
            attemptCount: 0,
            maxAttempts: MAX_ATTEMPTS,
            nextAttemptAt: now,
            lastAttemptAt: null,
            lastError: null,
            providerMessageId: null,
            acceptedAt: null,
            processingUntil: null,
          },
        });
      } else if (!existing) {
        await db.galleryEmailDelivery.create({
          data: {
            id: randomUUID(),
            guestSessionId: session.id,
            organizationId: session.organizationId,
            deliveryGrantId: issued.grant.id,
            recipientEmail: email,
            rawTokenEnc,
            status: "PENDING",
            maxAttempts: MAX_ATTEMPTS,
            nextAttemptAt: now,
          },
        });
      }
    }
  }

  if (session.deliveryStatus === "PENDING" || session.deliveryStatus === "FAILED") {
    await db.guestSession.update({
      where: { id: session.id },
      data: { deliveryStatus: "READY" },
    });
  }

  void baseUrl;
  return galleryUrlForToken(rawToken, deps?.env ?? process.env);
}

/**
 * Enqueue (idempotent) then attempt an immediate send when due.
 * Safe to call from session completion; never throws to callers — logs internally.
 */
export async function scheduleGalleryEmailAfterCompletion(
  guestSessionId: string,
  deps?: GalleryEmailDeps,
): Promise<EnqueueGalleryEmailResult> {
  try {
    const enqueued = await enqueueGalleryEmailDelivery(guestSessionId, deps);
    if (enqueued.outcome === "enqueued" && enqueued.deliveryId) {
      try {
        await processGalleryEmailDelivery(enqueued.deliveryId, deps);
      } catch (err) {
        console.error(
          "[gallery-email] immediate send failed",
          err instanceof Error ? err.message : "unknown",
        );
      }
    } else if (enqueued.outcome === "already_pending" && enqueued.deliveryId) {
      // Completion retry with an existing PENDING row — try again if due.
      try {
        await processGalleryEmailDelivery(enqueued.deliveryId, deps);
      } catch {
        // leave for sweep
      }
    }
    return enqueued;
  } catch (err) {
    console.error(
      "[gallery-email] enqueue failed",
      err instanceof Error ? err.message : "unknown",
    );
    return { outcome: "skipped", deliveryId: null, reason: "enqueue_error" };
  }
}

/**
 * Future admin resend entry point. Idempotent when already ACCEPTED unless forceRotate.
 * Does not expose a public HTTP route in this phase.
 */
export async function requestGalleryEmailResend(
  guestSessionId: string,
  opts: { forceRotate?: boolean; organizationId?: string } = {},
  deps?: GalleryEmailDeps,
): Promise<EnqueueGalleryEmailResult> {
  const db = getPrisma();
  const now = nowOf(deps);
  const session = await db.guestSession.findUnique({
    where: { id: guestSessionId },
    include: { galleryEmailDelivery: true },
  });
  if (!session) return { outcome: "skipped", deliveryId: null, reason: "session_not_found" };
  if (opts.organizationId && session.organizationId !== opts.organizationId) {
    return { outcome: "skipped", deliveryId: null, reason: "organization_mismatch" };
  }

  const existing = session.galleryEmailDelivery;
  if (existing?.status === "ACCEPTED" && !opts.forceRotate) {
    return { outcome: "already_accepted", deliveryId: existing.id };
  }

  if (existing && (opts.forceRotate || existing.status === "FAILED" || existing.status === "CANCELLED")) {
    await db.galleryEmailDelivery.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        rawTokenEnc: null,
        processingUntil: null,
        lastError: existing.status === "ACCEPTED" ? "resend_requested" : existing.lastError,
      },
    });
    await issueDeliveryGrant({ guestSessionId, rotate: true, now }).catch(() => null);
    // Reset session delivery status so a successful resend can move READY → SENT again.
    if (session.deliveryStatus === "SENT" || session.deliveryStatus === "FAILED") {
      await db.guestSession.update({
        where: { id: session.id },
        data: { deliveryStatus: "READY" },
      });
    }
  }

  const result = await enqueueGalleryEmailDelivery(guestSessionId, deps);
  if (result.deliveryId) {
    await processGalleryEmailDelivery(result.deliveryId, deps).catch(() => null);
  }
  return result;
}

export type ProcessDueGalleryEmailsResult = {
  claimed: number;
  accepted: number;
  retry: number;
  failed: number;
  skipped: number;
};

/** Sweep hook: process due PENDING and reclaim stale PROCESSING leases. */
export async function processDueGalleryEmails(
  now = new Date(),
  deps?: GalleryEmailDeps,
  limit = 25,
): Promise<ProcessDueGalleryEmailsResult> {
  const db = getPrisma();
  const due = await db.galleryEmailDelivery.findMany({
    where: {
      OR: [
        { status: "PENDING", nextAttemptAt: { lte: now } },
        { status: "PROCESSING", processingUntil: { lt: now } },
      ],
    },
    orderBy: { nextAttemptAt: "asc" },
    take: limit,
    select: { id: true },
  });

  const result: ProcessDueGalleryEmailsResult = {
    claimed: due.length,
    accepted: 0,
    retry: 0,
    failed: 0,
    skipped: 0,
  };

  for (const row of due) {
    const out = await processGalleryEmailDelivery(row.id, { ...deps, now: () => now });
    if (out.outcome === "accepted") result.accepted += 1;
    else if (out.outcome === "retry") result.retry += 1;
    else if (out.outcome === "failed") result.failed += 1;
    else result.skipped += 1;
  }

  return result;
}

export type { GalleryEmailDelivery, GuestSession };
