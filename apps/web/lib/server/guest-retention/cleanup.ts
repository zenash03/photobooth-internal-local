import { getPrisma } from "@memori-abadi/database";
import {
  StorageNotFoundError,
  StorageOperationError,
  type ObjectStorage,
} from "@memori-abadi/storage";
import { tryGetObjectStorage } from "@/lib/server/storage";

const DEFAULT_BATCH = 25;
const CLEANUP_LEASE_MS = 2 * 60 * 1000;

export type GuestRetentionCleanupDeps = {
  storage?: ObjectStorage;
  now?: () => Date;
  batchSize?: number;
};

export type GuestRetentionCleanupResult = {
  /** Sessions with expiresAt <= now that still needed work. */
  expiredSessionsFound: number;
  /** Sessions newly (or re-) marked status=EXPIRED this run. */
  sessionsExpired: number;
  /** Sessions with no remaining SessionPhoto rows after this run. */
  sessionsCleaned: number;
  /** Verified photo objects deleted from storage. */
  objectsDeleted: number;
  /** Storage delete failures (metadata retained for retry). */
  objectDeleteFailures: number;
  grantsRevoked: number;
  emailsCancelled: number;
  /** Expired upload authorizations cleaned (incomplete uploads). */
  uploadAuthsCleaned: number;
  uploadObjectsDeleted: number;
  /** Sessions still holding photo metadata after this run. */
  pendingCleanup: number;
  /** Already-EXPIRED sessions that still had photos (retry path). */
  retries: number;
};

function nowOf(deps?: GuestRetentionCleanupDeps): Date {
  return deps?.now?.() ?? new Date();
}

function storageOf(deps?: GuestRetentionCleanupDeps): ObjectStorage | null {
  if (deps?.storage) return deps.storage;
  const resolved = tryGetObjectStorage();
  return resolved.ok ? resolved.storage : null;
}

function redactCleanupError(message: string): string {
  return message
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .replace(/[A-Za-z0-9+/_-]{40,}/g, "[redacted]")
    .slice(0, 400);
}

async function deleteStorageObject(storage: ObjectStorage, key: string): Promise<"deleted" | "missing" | "failed"> {
  try {
    await storage.deleteObject(key);
    return "deleted";
  } catch (err) {
    if (err instanceof StorageNotFoundError) return "missing";
    if (err instanceof StorageOperationError) return "failed";
    return "failed";
  }
}

/**
 * Expire guest sessions past expiresAt, revoke grants, cancel pending email,
 * and delete private photo objects. Retry-safe and concurrent-worker safe.
 */
export async function cleanupExpiredGuestSessions(
  deps?: GuestRetentionCleanupDeps,
): Promise<GuestRetentionCleanupResult> {
  const db = getPrisma();
  const now = nowOf(deps);
  const batchSize = deps?.batchSize ?? DEFAULT_BATCH;
  const storage = storageOf(deps);

  const result: GuestRetentionCleanupResult = {
    expiredSessionsFound: 0,
    sessionsExpired: 0,
    sessionsCleaned: 0,
    objectsDeleted: 0,
    objectDeleteFailures: 0,
    grantsRevoked: 0,
    emailsCancelled: 0,
    uploadAuthsCleaned: 0,
    uploadObjectsDeleted: 0,
    pendingCleanup: 0,
    retries: 0,
  };

  // Candidates: past retention, lease free/stale, still need expire-mark or photo cleanup.
  const candidates = await db.guestSession.findMany({
    where: {
      expiresAt: { lte: now },
      AND: [
        { OR: [{ cleanupLeaseUntil: null }, { cleanupLeaseUntil: { lt: now } }] },
        {
          OR: [
            { status: { not: "EXPIRED" } },
            { photos: { some: {} } },
            { deliveryGrants: { some: { revokedAt: null } } },
            {
              galleryEmailDelivery: {
                is: {
                  OR: [
                    { status: { in: ["PENDING", "PROCESSING"] } },
                    { rawTokenEnc: { not: null } },
                  ],
                },
              },
            },
          ],
        },
      ],
    },
    orderBy: { expiresAt: "asc" },
    take: batchSize,
    select: { id: true, status: true, _count: { select: { photos: true } } },
  });

  result.expiredSessionsFound = candidates.length;

  if (!storage && candidates.length > 0) {
    // Still expire state / revoke / cancel email without storage; leave photos for later.
    console.error("[guest-retention] storage unavailable; expiring session state only");
  }

  for (const candidate of candidates) {
    if (candidate.status === "EXPIRED" && candidate._count.photos > 0) {
      result.retries += 1;
    }

    const leaseUntil = new Date(now.getTime() + CLEANUP_LEASE_MS);
    const claimed = await db.guestSession.updateMany({
      where: {
        id: candidate.id,
        expiresAt: { lte: now },
        OR: [{ cleanupLeaseUntil: null }, { cleanupLeaseUntil: { lt: now } }],
      },
      data: {
        cleanupLeaseUntil: leaseUntil,
        cleanupAttemptedAt: now,
      },
    });
    if (claimed.count !== 1) continue;

    const session = await db.guestSession.findUnique({
      where: { id: candidate.id },
      include: {
        photos: { select: { id: true, objectKey: true } },
        deliveryGrants: { select: { id: true, revokedAt: true } },
        galleryEmailDelivery: true,
        uploadAuthorizations: {
          where: { sessionPhotoId: null, status: { in: ["AUTHORIZED", "FAILED", "EXPIRED"] } },
          select: { id: true, objectKey: true, status: true, expiresAt: true, sessionPhotoId: true },
        },
      },
    });
    if (!session || session.expiresAt.getTime() > now.getTime()) {
      await db.guestSession.update({
        where: { id: candidate.id },
        data: { cleanupLeaseUntil: null },
      });
      continue;
    }

    // --- Fast state transitions (short DB work, no storage I/O) ---
    const wasExpired = session.status === "EXPIRED";
    await db.$transaction(async (tx) => {
      await tx.guestSession.update({
        where: { id: session.id },
        data: {
          status: "EXPIRED",
          deliveryStatus: "EXPIRED",
        },
      });

      const revoked = await tx.deliveryGrant.updateMany({
        where: { guestSessionId: session.id, revokedAt: null },
        data: { revokedAt: now },
      });
      result.grantsRevoked += revoked.count;

      if (session.galleryEmailDelivery) {
        const email = session.galleryEmailDelivery;
        if (email.status === "PENDING" || email.status === "PROCESSING" || email.rawTokenEnc) {
          const data: {
            rawTokenEnc: null;
            processingUntil: null;
            status?: "CANCELLED";
            lastError?: string;
          } = {
            rawTokenEnc: null,
            processingUntil: null,
          };
          if (email.status === "PENDING" || email.status === "PROCESSING") {
            data.status = "CANCELLED";
            data.lastError = "session_expired";
            result.emailsCancelled += 1;
          }
          // ACCEPTED / FAILED stay as historical status; only clear sealed token if present.
          await tx.galleryEmailDelivery.update({
            where: { id: email.id },
            data,
          });
        }
      }
    });
    if (!wasExpired) result.sessionsExpired += 1;

    // --- Storage deletes outside the transaction ---
    let deleteFailures = 0;
    let lastError: string | null = null;

    if (storage) {
      for (const photo of session.photos) {
        const del = await deleteStorageObject(storage, photo.objectKey);
        if (del === "failed") {
          deleteFailures += 1;
          result.objectDeleteFailures += 1;
          lastError = redactCleanupError(`photo_delete_failed:${photo.id}`);
          continue;
        }
        result.objectsDeleted += 1;
        await db.sessionPhoto.deleteMany({ where: { id: photo.id } });
      }

      // Incomplete / abandoned uploads for this session (never verified photos).
      for (const auth of session.uploadAuthorizations) {
        if (auth.sessionPhotoId) continue;
        if (auth.expiresAt.getTime() > now.getTime() && auth.status === "AUTHORIZED") continue;
        // Do not delete a key that became a verified photo (race).
        const verified = await db.sessionPhoto.findFirst({
          where: { objectKey: auth.objectKey },
          select: { id: true },
        });
        if (verified) {
          await db.guestUploadAuthorization.update({
            where: { id: auth.id },
            data: { status: "EXPIRED", sessionPhotoId: verified.id },
          });
          continue;
        }
        const del = await deleteStorageObject(storage, auth.objectKey);
        if (del === "failed") {
          deleteFailures += 1;
          result.objectDeleteFailures += 1;
          lastError = redactCleanupError(`upload_auth_delete_failed:${auth.id}`);
          await db.guestUploadAuthorization.update({
            where: { id: auth.id },
            data: { status: "EXPIRED" },
          });
          continue;
        }
        if (del === "deleted" || del === "missing") {
          result.uploadObjectsDeleted += 1;
        }
        await db.guestUploadAuthorization.deleteMany({ where: { id: auth.id } });
        result.uploadAuthsCleaned += 1;
      }
    } else if (session.photos.length > 0) {
      deleteFailures = session.photos.length;
      result.objectDeleteFailures += session.photos.length;
      lastError = "storage_unavailable";
    }

    const remainingPhotos = await db.sessionPhoto.count({ where: { guestSessionId: session.id } });
    if (remainingPhotos === 0 && deleteFailures === 0) {
      result.sessionsCleaned += 1;
      await db.guestSession.update({
        where: { id: session.id },
        data: {
          cleanupLeaseUntil: null,
          cleanupLastError: null,
        },
      });
    } else {
      result.pendingCleanup += 1;
      await db.guestSession.update({
        where: { id: session.id },
        data: {
          cleanupLeaseUntil: null,
          cleanupLastError: lastError ?? (remainingPhotos > 0 ? "photos_remain" : null),
        },
      });
    }
  }

  // Global incomplete-upload sweep (authorizations past expiry, never verified).
  if (storage) {
    const uploadCleanup = await cleanupExpiredUploadAuthorizations({ storage, now, batchSize });
    result.uploadAuthsCleaned += uploadCleanup.authsCleaned;
    result.uploadObjectsDeleted += uploadCleanup.objectsDeleted;
    result.objectDeleteFailures += uploadCleanup.failures;
  }

  // Recount pending for accurate metric after this batch.
  result.pendingCleanup = await db.guestSession.count({
    where: {
      expiresAt: { lte: now },
      photos: { some: {} },
    },
  });

  return result;
}

export type UploadAuthCleanupResult = {
  authsCleaned: number;
  objectsDeleted: number;
  failures: number;
};

/**
 * Delete abandoned upload objects whose authorization has expired and never
 * produced a SessionPhoto. Never deletes verified photo objects.
 */
export async function cleanupExpiredUploadAuthorizations(input: {
  storage: ObjectStorage;
  now?: Date;
  batchSize?: number;
}): Promise<UploadAuthCleanupResult> {
  const db = getPrisma();
  const now = input.now ?? new Date();
  const batchSize = input.batchSize ?? DEFAULT_BATCH;
  const result: UploadAuthCleanupResult = { authsCleaned: 0, objectsDeleted: 0, failures: 0 };

  const auths = await db.guestUploadAuthorization.findMany({
    where: {
      sessionPhotoId: null,
      expiresAt: { lte: now },
      status: { in: ["AUTHORIZED", "FAILED", "EXPIRED"] },
    },
    orderBy: { expiresAt: "asc" },
    take: batchSize,
    select: { id: true, objectKey: true, guestSessionId: true },
  });

  for (const auth of auths) {
    // Skip if a verified photo now owns this key (should be unique, but be safe).
    const photo = await db.sessionPhoto.findFirst({
      where: { objectKey: auth.objectKey },
      select: { id: true, guestSessionId: true },
    });
    if (photo) {
      await db.guestUploadAuthorization.update({
        where: { id: auth.id },
        data: { status: "COMPLETED", sessionPhotoId: photo.id },
      });
      continue;
    }

    // Skip keys belonging to an unexpired session's verified set (defensive).
    const session = await db.guestSession.findUnique({
      where: { id: auth.guestSessionId },
      select: { expiresAt: true },
    });
    if (session && session.expiresAt.getTime() > now.getTime()) {
      // Authorization expired but session has not — still safe to drop abandoned upload object
      // as long as it is not a SessionPhoto. Proceed.
    }

    const del = await deleteStorageObject(input.storage, auth.objectKey);
    if (del === "failed") {
      result.failures += 1;
      await db.guestUploadAuthorization.update({
        where: { id: auth.id },
        data: { status: "EXPIRED" },
      });
      continue;
    }
    if (del === "deleted" || del === "missing") {
      result.objectsDeleted += 1;
    }
    await db.guestUploadAuthorization.deleteMany({ where: { id: auth.id } });
    result.authsCleaned += 1;
  }

  return result;
}

/** Safe summary for logs / cron responses. Never includes tokens or URLs. */
export function summarizeGuestRetentionCleanup(result: GuestRetentionCleanupResult): Record<string, number> {
  return {
    expiredSessionsFound: result.expiredSessionsFound,
    sessionsExpired: result.sessionsExpired,
    sessionsCleaned: result.sessionsCleaned,
    objectsDeleted: result.objectsDeleted,
    objectDeleteFailures: result.objectDeleteFailures,
    grantsRevoked: result.grantsRevoked,
    emailsCancelled: result.emailsCancelled,
    uploadAuthsCleaned: result.uploadAuthsCleaned,
    uploadObjectsDeleted: result.uploadObjectsDeleted,
    pendingCleanup: result.pendingCleanup,
    retries: result.retries,
  };
}
