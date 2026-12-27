import { createHash, randomUUID } from "node:crypto";
import type { Readable } from "node:stream";
import type {
  AuthorizeGuestUploadRequest,
  CompleteGuestSessionRequest,
  CreateGuestSessionRequest,
  GuestSessionView,
  GuestUploadAuthorizationView,
  GuestUploadCompleteView,
  SessionPhotoView,
} from "@memori-abadi/contracts";
import {
  addSessionPhoto,
  attachGuestSessionPayment,
  completeGuestSession,
  createGuestSession,
  getPrisma,
  GuestSessionError,
  isGuestSessionAcceptingUploads,
  type GuestSession,
  type GuestUploadAuthorization,
  type Organization,
  type Photobox,
  type SessionPhoto,
} from "@memori-abadi/database";
import {
  buildGuestPhotoObjectKey,
  DEFAULT_MAX_OBJECT_BYTES,
  DEFAULT_UPLOAD_URL_TTL_SECONDS,
  StorageConfigError,
  StorageNotFoundError,
  StorageOperationError,
  StorageValidationError,
  type ObjectStorage,
} from "@memori-abadi/storage";
import { finalizeSessionDelivery } from "@/lib/server/gallery-email/service";
import { tryGetObjectStorage } from "@/lib/server/storage";
import { GuestPhotoError } from "./errors";

export type DeviceContext = Photobox & {
  organization: Organization;
};

export type GuestPhotoServiceDeps = {
  storage?: ObjectStorage;
  now?: () => Date;
};

function nowOf(deps?: GuestPhotoServiceDeps): Date {
  return deps?.now?.() ?? new Date();
}

function storageOf(deps?: GuestPhotoServiceDeps): ObjectStorage {
  if (deps?.storage) return deps.storage;
  const resolved = tryGetObjectStorage();
  if (!resolved.ok) {
    throw new GuestPhotoError(503, "STORAGE_UNAVAILABLE", "Private photo storage is not configured.");
  }
  return resolved.storage;
}

function mapGuestSessionError(err: GuestSessionError): GuestPhotoError {
  const msg = err.message;
  if (/not found/i.test(msg)) return new GuestPhotoError(404, "NOT_FOUND", msg);
  if (/does not belong/i.test(msg)) return new GuestPhotoError(404, "NOT_FOUND", msg);
  if (/pending uploads/i.test(msg) || /required photo/i.test(msg) || /ORIGINAL photo/i.test(msg)) {
    return new GuestPhotoError(409, "SESSION_INCOMPLETE", msg);
  }
  if (/closed/i.test(msg) || /expired/i.test(msg)) {
    return new GuestPhotoError(409, "SESSION_CLOSED", msg);
  }
  return new GuestPhotoError(400, "BAD_REQUEST", msg);
}

function rethrowKnown(err: unknown): never {
  if (err instanceof GuestPhotoError) throw err;
  if (err instanceof GuestSessionError) throw mapGuestSessionError(err);
  if (err instanceof StorageConfigError) {
    throw new GuestPhotoError(503, "STORAGE_UNAVAILABLE", "Private photo storage is not configured.");
  }
  if (err instanceof StorageValidationError) {
    throw new GuestPhotoError(400, "BAD_REQUEST", err.message);
  }
  if (err instanceof StorageNotFoundError) {
    throw new GuestPhotoError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded object was not found in storage.");
  }
  if (err instanceof StorageOperationError) {
    throw new GuestPhotoError(503, "STORAGE_UNAVAILABLE", "Private photo storage is temporarily unavailable.");
  }
  throw err;
}

async function sha256Readable(stream: Readable): Promise<{ hash: string; bytes: number }> {
  const hash = createHash("sha256");
  let bytes = 0;
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    bytes += buf.length;
    hash.update(buf);
  }
  return { hash: hash.digest("hex"), bytes };
}

function toPhotoView(photo: SessionPhoto): SessionPhotoView {
  return {
    photoId: photo.id,
    kind: photo.kind,
    sequence: photo.sequence,
    contentType: photo.contentType,
    byteSize: photo.byteSize,
    sha256: photo.sha256,
    createdAt: photo.createdAt.toISOString(),
  };
}

async function loadSessionForDevice(sessionId: string, device: DeviceContext, now: Date) {
  const db = getPrisma();
  const session = await db.guestSession.findUnique({
    where: { id: sessionId },
    include: {
      photos: { orderBy: [{ kind: "asc" }, { sequence: "asc" }] },
      uploadAuthorizations: {
        where: { status: "AUTHORIZED" },
        select: { id: true, expiresAt: true },
      },
    },
  });
  if (!session || session.photoboxId !== device.id) {
    throw new GuestPhotoError(404, "NOT_FOUND", "Guest session not found");
  }
  // Soft-expire for status views without writing (cleanup job is a later phase).
  const status =
    session.status === "OPEN" && session.expiresAt.getTime() <= now.getTime() ? "EXPIRED" : session.status;
  return { ...session, status };
}

function toSessionView(
  session: Awaited<ReturnType<typeof loadSessionForDevice>>,
  now: Date,
  extras?: { galleryUrl?: string | null },
): GuestSessionView {
  const pendingUploads = session.uploadAuthorizations.filter((a) => a.expiresAt.getTime() > now.getTime()).length;
  return {
    sessionId: session.id,
    boothSessionId: session.boothSessionId,
    status: session.status,
    deliveryStatus: session.deliveryStatus,
    paymentId: session.paymentId,
    customerEmail: session.customerEmail,
    expiresAt: session.expiresAt.toISOString(),
    completedAt: session.completedAt?.toISOString() ?? null,
    createdAt: session.createdAt.toISOString(),
    photos: session.photos.map(toPhotoView),
    pendingUploads,
    ...(extras?.galleryUrl !== undefined ? { galleryUrl: extras.galleryUrl } : {}),
  };
}

async function safeDeleteObject(storage: ObjectStorage, key: string): Promise<void> {
  try {
    await storage.deleteObject(key);
  } catch (err) {
    if (err instanceof StorageNotFoundError) return;
    console.error("[guest-photos] failed to delete incomplete upload object");
  }
}

/**
 * Create or retrieve a guest session for this photobox.
 * organizationId is always taken from the authenticated device.
 */
export async function ensureGuestSession(
  device: DeviceContext,
  input: CreateGuestSessionRequest,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestSessionView> {
  const db = getPrisma();
  const now = nowOf(deps);
  try {
    const existing = await db.guestSession.findUnique({
      where: {
        photoboxId_boothSessionId: { photoboxId: device.id, boothSessionId: input.boothSessionId },
      },
    });

    let session: GuestSession;
    if (existing) {
      session = existing;
      if (input.paymentId && !existing.paymentId) {
        session = await attachGuestSessionPayment({
          guestSessionId: existing.id,
          paymentId: input.paymentId,
        });
      } else if (input.paymentId && existing.paymentId && existing.paymentId !== input.paymentId) {
        throw new GuestPhotoError(409, "BAD_REQUEST", "Guest session already linked to a different payment");
      }
      if (input.customerEmail && !existing.customerEmail) {
        session = await db.guestSession.update({
          where: { id: existing.id },
          data: { customerEmail: input.customerEmail.trim().toLowerCase() },
        });
      }
    } else {
      session = await createGuestSession({
        photoboxId: device.id,
        boothSessionId: input.boothSessionId,
        ...(input.customerEmail !== undefined ? { customerEmail: input.customerEmail } : {}),
        ...(input.paymentId !== undefined ? { paymentId: input.paymentId } : {}),
        now,
      });
    }

    const loaded = await loadSessionForDevice(session.id, device, now);
    return toSessionView(loaded, now);
  } catch (err) {
    rethrowKnown(err);
  }
}

export async function getGuestSessionStatus(
  device: DeviceContext,
  sessionId: string,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestSessionView> {
  const now = nowOf(deps);
  try {
    const loaded = await loadSessionForDevice(sessionId, device, now);
    return toSessionView(loaded, now);
  } catch (err) {
    rethrowKnown(err);
  }
}

export async function linkGuestSessionPayment(
  device: DeviceContext,
  sessionId: string,
  paymentId: string,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestSessionView> {
  const now = nowOf(deps);
  try {
    const loaded = await loadSessionForDevice(sessionId, device, now);
    if (!isGuestSessionAcceptingUploads(loaded, now) && loaded.status !== "COMPLETED") {
      throw new GuestPhotoError(409, "SESSION_CLOSED", "Guest session is closed");
    }
    await attachGuestSessionPayment({ guestSessionId: loaded.id, paymentId });
    const refreshed = await loadSessionForDevice(sessionId, device, now);
    return toSessionView(refreshed, now);
  } catch (err) {
    rethrowKnown(err);
  }
}

export async function authorizeGuestUpload(
  device: DeviceContext,
  sessionId: string,
  input: AuthorizeGuestUploadRequest,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestUploadAuthorizationView> {
  const db = getPrisma();
  const now = nowOf(deps);
  const storage = storageOf(deps);

  try {
    const session = await loadSessionForDevice(sessionId, device, now);
    if (session.boothSessionId !== input.boothSessionId) {
      throw new GuestPhotoError(400, "BAD_REQUEST", "boothSessionId does not match this guest session");
    }
    if (!isGuestSessionAcceptingUploads(session, now)) {
      throw new GuestPhotoError(409, "SESSION_CLOSED", "Guest session is not accepting uploads");
    }

    if (input.byteSize > storageMaxBytes()) {
      throw new GuestPhotoError(400, "BAD_REQUEST", "byteSize exceeds configured storage limit");
    }

    const existingPhoto = session.photos.find((p) => p.kind === input.kind && p.sequence === input.sequence);
    if (existingPhoto) {
      throw new GuestPhotoError(409, "BAD_REQUEST", "Photo sequence already verified for this session");
    }

    const openAuth = await db.guestUploadAuthorization.findFirst({
      where: {
        guestSessionId: session.id,
        kind: input.kind,
        sequence: input.sequence,
        status: "AUTHORIZED",
      },
      orderBy: { createdAt: "desc" },
    });

    if (openAuth && openAuth.expiresAt.getTime() > now.getTime()) {
      if (
        openAuth.contentType === input.contentType &&
        openAuth.expectedByteSize === input.byteSize &&
        openAuth.expectedSha256 === input.sha256
      ) {
        const signed = await storage.createUploadUrl({
          key: openAuth.objectKey,
          contentType: openAuth.contentType,
          contentLength: openAuth.expectedByteSize,
          expiresInSeconds: Math.max(
            60,
            Math.floor((openAuth.expiresAt.getTime() - now.getTime()) / 1000),
          ),
        });
        return toUploadView(openAuth, signed.url, signed.requiredHeaders, openAuth.expiresAt);
      }
      // Different metadata for the same slot: retire the previous authorization and object.
      await db.guestUploadAuthorization.update({
        where: { id: openAuth.id },
        data: { status: "FAILED" },
      });
      await safeDeleteObject(storage, openAuth.objectKey);
    } else if (openAuth) {
      await db.guestUploadAuthorization.update({
        where: { id: openAuth.id },
        data: { status: "EXPIRED" },
      });
      await safeDeleteObject(storage, openAuth.objectKey);
    }

    const objectKey = buildGuestPhotoObjectKey({
      prefix: "photos",
      parts: [device.organizationId, session.id, input.kind.toLowerCase()],
      contentType: input.contentType,
    });
    const expiresAt = new Date(now.getTime() + DEFAULT_UPLOAD_URL_TTL_SECONDS * 1000);

    const auth = await db.guestUploadAuthorization.create({
      data: {
        id: randomUUID(),
        guestSessionId: session.id,
        photoboxId: device.id,
        organizationId: device.organizationId,
        kind: input.kind,
        sequence: input.sequence,
        objectKey,
        contentType: input.contentType,
        expectedByteSize: input.byteSize,
        expectedSha256: input.sha256,
        status: "AUTHORIZED",
        expiresAt,
      },
    });

    const signed = await storage.createUploadUrl({
      key: objectKey,
      contentType: input.contentType,
      contentLength: input.byteSize,
      expiresInSeconds: DEFAULT_UPLOAD_URL_TTL_SECONDS,
      metadata: {
        "guest-session-id": session.id,
        "upload-id": auth.id,
        kind: input.kind,
        sequence: String(input.sequence),
      },
    });

    return toUploadView(auth, signed.url, signed.requiredHeaders, signed.expiresAt);
  } catch (err) {
    rethrowKnown(err);
  }
}

function storageMaxBytes(): number {
  // createUploadUrl also enforces the configured ceiling; this is an early request-time check.
  const raw = process.env["STORAGE_MAX_OBJECT_BYTES"]?.trim();
  if (raw) {
    const n = Number(raw);
    if (Number.isInteger(n) && n > 0) return n;
  }
  return DEFAULT_MAX_OBJECT_BYTES;
}

function toUploadView(
  auth: GuestUploadAuthorization,
  uploadUrl: string,
  requiredHeaders: Record<string, string>,
  expiresAt: Date,
): GuestUploadAuthorizationView {
  return {
    uploadId: auth.id,
    uploadUrl,
    requiredHeaders,
    expiresAt: expiresAt.toISOString(),
    kind: auth.kind,
    sequence: auth.sequence,
    contentType: auth.contentType,
    byteSize: auth.expectedByteSize,
    sha256: auth.expectedSha256,
  };
}

export async function completeGuestUpload(
  device: DeviceContext,
  sessionId: string,
  uploadId: string,
  boothSessionId: string | undefined,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestUploadCompleteView> {
  const db = getPrisma();
  const now = nowOf(deps);
  const storage = storageOf(deps);

  try {
    const session = await loadSessionForDevice(sessionId, device, now);
    if (boothSessionId && boothSessionId !== session.boothSessionId) {
      throw new GuestPhotoError(400, "BAD_REQUEST", "boothSessionId does not match this guest session");
    }
    if (!isGuestSessionAcceptingUploads(session, now)) {
      throw new GuestPhotoError(409, "SESSION_CLOSED", "Guest session is not accepting uploads");
    }

    const auth = await db.guestUploadAuthorization.findUnique({ where: { id: uploadId } });
    if (!auth || auth.guestSessionId !== session.id) {
      throw new GuestPhotoError(404, "NOT_FOUND", "Upload authorization not found");
    }
    if (auth.photoboxId !== device.id || auth.organizationId !== device.organizationId) {
      throw new GuestPhotoError(404, "NOT_FOUND", "Upload authorization not found");
    }

    if (auth.status === "COMPLETED" && auth.sessionPhotoId) {
      const photo = await db.sessionPhoto.findUnique({ where: { id: auth.sessionPhotoId } });
      if (photo) {
        const refreshed = await loadSessionForDevice(sessionId, device, now);
        return { uploadId: auth.id, photo: toPhotoView(photo), session: toSessionView(refreshed, now) };
      }
    }

    // Replay / race: photo already verified for this slot with same object key.
    const existingPhoto = session.photos.find((p) => p.kind === auth.kind && p.sequence === auth.sequence);
    if (existingPhoto) {
      if (existingPhoto.objectKey === auth.objectKey && existingPhoto.sha256 === auth.expectedSha256) {
        await db.guestUploadAuthorization.update({
          where: { id: auth.id },
          data: { status: "COMPLETED", completedAt: now, sessionPhotoId: existingPhoto.id },
        });
        const refreshed = await loadSessionForDevice(sessionId, device, now);
        return {
          uploadId: auth.id,
          photo: toPhotoView(existingPhoto),
          session: toSessionView(refreshed, now),
        };
      }
      throw new GuestPhotoError(409, "BAD_REQUEST", "Photo sequence already verified for this session");
    }

    if (auth.status === "EXPIRED" || auth.expiresAt.getTime() <= now.getTime()) {
      if (auth.status === "AUTHORIZED") {
        await db.guestUploadAuthorization.update({
          where: { id: auth.id },
          data: { status: "EXPIRED" },
        });
      }
      await safeDeleteObject(storage, auth.objectKey);
      throw new GuestPhotoError(410, "UPLOAD_EXPIRED", "Upload authorization has expired");
    }

    if (auth.status !== "AUTHORIZED") {
      throw new GuestPhotoError(409, "BAD_REQUEST", "Upload authorization is no longer active");
    }

    // Key must stay under this session's opaque prefix (prevents substitution).
    const expectedPrefix = `photos/${device.organizationId}/${session.id}/`;
    if (!auth.objectKey.startsWith(expectedPrefix)) {
      throw new GuestPhotoError(422, "UPLOAD_VERIFICATION_FAILED", "Object key does not belong to this session");
    }

    let head;
    try {
      head = await storage.headObject(auth.objectKey);
    } catch (err) {
      if (err instanceof StorageNotFoundError) {
        throw new GuestPhotoError(
          422,
          "UPLOAD_VERIFICATION_FAILED",
          "Uploaded object was not found in storage.",
        );
      }
      rethrowKnown(err);
    }

    if (head.contentLength !== null && head.contentLength !== auth.expectedByteSize) {
      await markFailedAndCleanup(db, storage, auth);
      throw new GuestPhotoError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded object size does not match");
    }
    if (head.contentType) {
      const actual = head.contentType.split(";")[0]?.trim().toLowerCase() ?? "";
      if (actual && actual !== auth.contentType) {
        await markFailedAndCleanup(db, storage, auth);
        throw new GuestPhotoError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded object content type does not match");
      }
    }

    // S3/MinIO HEAD does not provide a trustworthy app-level SHA-256. Stream the object and hash it.
    let digest: { hash: string; bytes: number };
    try {
      const obj = await storage.getObject(auth.objectKey);
      digest = await sha256Readable(obj.body);
    } catch (err) {
      if (err instanceof StorageNotFoundError) {
        throw new GuestPhotoError(
          422,
          "UPLOAD_VERIFICATION_FAILED",
          "Uploaded object was not found in storage.",
        );
      }
      rethrowKnown(err);
    }

    if (digest.bytes !== auth.expectedByteSize || digest.hash !== auth.expectedSha256) {
      await markFailedAndCleanup(db, storage, auth);
      throw new GuestPhotoError(422, "UPLOAD_VERIFICATION_FAILED", "Uploaded object checksum or size mismatch");
    }

    let photo: SessionPhoto;
    try {
      photo = await addSessionPhoto({
        guestSessionId: session.id,
        kind: auth.kind,
        objectKey: auth.objectKey,
        contentType: auth.contentType,
        byteSize: auth.expectedByteSize,
        sha256: auth.expectedSha256,
        sequence: auth.sequence,
      });
    } catch {
      // Unique conflict: another complete won the race. Prefer the verified row if it matches.
      const raced = await db.sessionPhoto.findUnique({
        where: {
          guestSessionId_kind_sequence: {
            guestSessionId: session.id,
            kind: auth.kind,
            sequence: auth.sequence,
          },
        },
      });
      if (raced && raced.objectKey === auth.objectKey && raced.sha256 === auth.expectedSha256) {
        photo = raced;
      } else {
        // Keep the verified object; do not delete — may belong to the winning complete.
        throw new GuestPhotoError(409, "BAD_REQUEST", "Photo sequence already verified for this session");
      }
    }

    await db.guestUploadAuthorization.update({
      where: { id: auth.id },
      data: { status: "COMPLETED", completedAt: now, sessionPhotoId: photo.id },
    });

    const refreshed = await loadSessionForDevice(sessionId, device, now);
    return { uploadId: auth.id, photo: toPhotoView(photo), session: toSessionView(refreshed, now) };
  } catch (err) {
    rethrowKnown(err);
  }
}

async function markFailedAndCleanup(
  db: ReturnType<typeof getPrisma>,
  storage: ObjectStorage,
  auth: GuestUploadAuthorization,
): Promise<void> {
  await db.guestUploadAuthorization.update({
    where: { id: auth.id },
    data: { status: "FAILED" },
  });
  await safeDeleteObject(storage, auth.objectKey);
}

export async function finishGuestSession(
  device: DeviceContext,
  sessionId: string,
  input: CompleteGuestSessionRequest,
  deps?: GuestPhotoServiceDeps,
): Promise<GuestSessionView> {
  const now = nowOf(deps);
  try {
    await loadSessionForDevice(sessionId, device, now);
    await completeGuestSession({
      guestSessionId: sessionId,
      photoboxId: device.id,
      ...(input.required ? { required: input.required } : {}),
      now,
    });
    // Best-effort grant + email — completion must not fail if mail/outbox has issues.
    const delivery = await finalizeSessionDelivery(sessionId);
    const refreshed = await loadSessionForDevice(sessionId, device, now);
    return toSessionView(refreshed, now, { galleryUrl: delivery.galleryUrl });
  } catch (err) {
    rethrowKnown(err);
  }
}

export function guestPhotoErrorResponse(err: unknown): Response | null {
  if (!(err instanceof GuestPhotoError)) return null;
  return Response.json(
    { error: { code: err.code, message: err.message } },
    { status: err.status, headers: { "Cache-Control": "no-store" } },
  );
}
