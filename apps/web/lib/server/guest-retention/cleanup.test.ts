import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { after, describe, it } from "node:test";
import {
  addSessionPhoto,
  completeGuestSession,
  createGuestSession,
  getPrisma,
  issueDeliveryGrant,
} from "@memori-abadi/database";
import { encryptSecret, parseSecretsKey } from "@memori-abadi/security";
import type {
  GetObjectResult,
  ObjectStorage,
  PutObjectInput,
  PutObjectResult,
  SignedUrlResult,
  StorageObjectMetadata,
} from "@memori-abadi/storage";
import { StorageNotFoundError, StorageOperationError } from "@memori-abadi/storage";
import { assertGalleryAccess, resolveGallery } from "@/lib/server/gallery/service";
import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import {
  cleanupExpiredGuestSessions,
  cleanupExpiredUploadAuthorizations,
  summarizeGuestRetentionCleanup,
} from "./cleanup";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const sessionIds: string[] = [];

class MemoryObjectStorage implements ObjectStorage {
  readonly bucket = "retention-test";
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  failDeletes = new Set<string>();
  deleteCalls: string[] = [];

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const body = Buffer.isBuffer(input.body)
      ? input.body
      : Buffer.from(await readableToBuffer(input.body as Readable));
    this.objects.set(input.key, { body, contentType: input.contentType });
    return { key: input.key, etag: null };
  }

  async getObject(key: string): Promise<GetObjectResult> {
    const obj = this.objects.get(key);
    if (!obj) throw new StorageNotFoundError();
    return {
      key,
      body: Readable.from(obj.body),
      contentType: obj.contentType,
      contentLength: obj.body.length,
      etag: null,
      lastModified: new Date(),
      metadata: {},
    };
  }

  async deleteObject(key: string): Promise<void> {
    this.deleteCalls.push(key);
    if (this.failDeletes.has(key)) throw new StorageOperationError("delete failed");
    if (!this.objects.has(key)) throw new StorageNotFoundError();
    this.objects.delete(key);
  }

  async headObject(key: string): Promise<StorageObjectMetadata> {
    const obj = this.objects.get(key);
    if (!obj) throw new StorageNotFoundError();
    return {
      key,
      contentType: obj.contentType,
      contentLength: obj.body.length,
      etag: null,
      lastModified: new Date(),
      metadata: {},
    };
  }

  async objectExists(key: string): Promise<boolean> {
    return this.objects.has(key);
  }

  async createUploadUrl(input: {
    key: string;
    contentType: string;
    contentLength: number;
  }): Promise<SignedUrlResult> {
    return {
      url: `https://storage.test/upload/${input.key}`,
      key: input.key,
      expiresAt: new Date(Date.now() + 900_000),
      requiredHeaders: { "content-type": input.contentType },
    };
  }

  async createDownloadUrl(input: { key: string; expiresInSeconds?: number }): Promise<SignedUrlResult> {
    if (!this.objects.has(input.key)) throw new StorageNotFoundError();
    return {
      url: `https://storage.test/download/${encodeURIComponent(input.key)}`,
      key: input.key,
      expiresAt: new Date(Date.now() + (input.expiresInSeconds ?? 900) * 1000),
      requiredHeaders: {},
    };
  }
}

async function readableToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  assert.ok(raw, "SECRETS_KEY required");
  return parseSecretsKey(raw);
}

async function readySession(label: string, opts?: { email?: string | null }) {
  const org = await prisma.organization.create({
    data: { name: `${label} ${randomUUID()}`, slug: `ret-${randomUUID().slice(0, 8)}` },
  });
  orgIds.push(org.id);
  const box = await prisma.photobox.create({
    data: {
      organizationId: org.id,
      name: "Booth",
      hardwareId: `hw-${randomUUID()}`,
      tokenHash: `tok-${randomUUID()}`,
    },
  });
  photoboxIds.push(box.id);
  const session = await createGuestSession({
    photoboxId: box.id,
    boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    customerEmail: opts?.email === undefined ? "guest@example.com" : opts.email,
  });
  sessionIds.push(session.id);

  const originalKey = `photos/${org.id}/${session.id}/original/${randomUUID().replace(/-/g, "")}.jpg`;
  const framedKey = `photos/${org.id}/${session.id}/framed/${randomUUID().replace(/-/g, "")}.png`;
  await addSessionPhoto({
    guestSessionId: session.id,
    kind: "ORIGINAL",
    objectKey: originalKey,
    contentType: "image/jpeg",
    byteSize: 12,
    sha256: createHash("sha256").update(`${label}-orig`).digest("hex"),
    sequence: 1,
  });
  await addSessionPhoto({
    guestSessionId: session.id,
    kind: "FRAMED",
    objectKey: framedKey,
    contentType: "image/png",
    byteSize: 20,
    sha256: createHash("sha256").update(`${label}-framed`).digest("hex"),
    sequence: 1,
  });
  await completeGuestSession({ guestSessionId: session.id, photoboxId: box.id });
  const fresh = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
  return { org, box, session: fresh, originalKey, framedKey };
}

async function seedStorage(storage: MemoryObjectStorage, sessionId: string) {
  const photos = await prisma.sessionPhoto.findMany({ where: { guestSessionId: sessionId } });
  for (const photo of photos) {
    await storage.putObject({
      key: photo.objectKey,
      body: Buffer.from("photo"),
      contentType: photo.contentType,
    });
  }
  return photos;
}

after(async () => {
  if (sessionIds.length) {
    await prisma.galleryEmailDelivery.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestUploadAuthorization.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.deliveryGrant.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.sessionPhoto.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestSession.deleteMany({ where: { id: { in: sessionIds } } });
  }
  if (photoboxIds.length) await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("guest photo retention cleanup", () => {
  it("denies gallery at exact expiresAt and after cleanup", async () => {
    const storage = new MemoryObjectStorage();
    const { session } = await readySession("Exact");
    const { rawToken, grant } = await issueDeliveryGrant({ guestSessionId: session.id });
    await seedStorage(storage, session.id);

    const expiresAt = new Date(Date.now() + 60_000);
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt },
    });

    // Still valid one ms before expiry.
    assertGalleryAccess(
      { guestSessionId: session.id, expiresAt: grant.expiresAt, revokedAt: null },
      {
        id: session.id,
        status: "COMPLETED",
        deliveryStatus: "READY",
        expiresAt,
        photos: [{ id: "p" }],
      },
      new Date(expiresAt.getTime() - 1),
    );

    // Exactly at expiresAt — retention ends.
    assert.throws(
      () =>
        assertGalleryAccess(
          { guestSessionId: session.id, expiresAt: grant.expiresAt, revokedAt: null },
          {
            id: session.id,
            status: "COMPLETED",
            deliveryStatus: "READY",
            expiresAt,
            photos: [{ id: "p" }],
          },
          expiresAt,
        ),
      GalleryUnavailableError,
    );

    const past = new Date(Date.now() - 1000);
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: past },
    });
    await assert.rejects(() => resolveGallery(rawToken, { storage }), GalleryUnavailableError);
    await cleanupExpiredGuestSessions({ storage, now: () => new Date() });
    await assert.rejects(() => resolveGallery(rawToken, { storage }), GalleryUnavailableError);
  });

  it("deletes objects and photo metadata on successful cleanup", async () => {
    const storage = new MemoryObjectStorage();
    const { session, originalKey, framedKey } = await readySession("Ok");
    const { grant } = await issueDeliveryGrant({ guestSessionId: session.id });
    await seedStorage(storage, session.id);

    const now = new Date();
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const result = await cleanupExpiredGuestSessions({ storage, now: () => now, batchSize: 50 });
    assert.ok(result.expiredSessionsFound >= 1);
    assert.ok(result.sessionsExpired >= 1);
    assert.ok(result.objectsDeleted >= 2);
    assert.equal(result.objectDeleteFailures, 0);
    assert.ok(result.grantsRevoked >= 1);

    const fresh = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(fresh.status, "EXPIRED");
    assert.equal(fresh.deliveryStatus, "EXPIRED");
    assert.equal(fresh.cleanupLastError, null);

    const photos = await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } });
    assert.equal(photos, 0);
    assert.equal(storage.objects.has(originalKey), false);
    assert.equal(storage.objects.has(framedKey), false);

    const revoked = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: grant.id } });
    assert.ok(revoked.revokedAt);

    const summary = summarizeGuestRetentionCleanup(result);
    assert.equal(typeof summary.pendingCleanup, "number");
    assert.equal("rawToken" in summary, false);
  });

  it("treats already-missing objects as successfully deleted", async () => {
    const storage = new MemoryObjectStorage();
    const { session, originalKey } = await readySession("Missing");
    await seedStorage(storage, session.id);
    storage.objects.delete(originalKey);

    const now = new Date();
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const result = await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.ok(result.objectsDeleted >= 2);
    assert.equal(result.objectDeleteFailures, 0);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 0);
  });

  it("retains metadata and retries after storage deletion failure", async () => {
    const storage = new MemoryObjectStorage();
    const { session, originalKey, framedKey } = await readySession("Fail");
    await seedStorage(storage, session.id);
    storage.failDeletes.add(originalKey);

    const now = new Date();
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const first = await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.ok(first.objectDeleteFailures >= 1);
    assert.ok(first.pendingCleanup >= 1);

    const mid = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(mid.status, "EXPIRED");
    assert.ok(mid.cleanupLastError);
    assert.match(mid.cleanupLastError!, /photo_delete_failed/);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 1);
    assert.equal(storage.objects.has(originalKey), true);
    assert.equal(storage.objects.has(framedKey), false);

    storage.failDeletes.clear();
    const second = await cleanupExpiredGuestSessions({
      storage,
      now: () => new Date(now.getTime() + 1000),
    });
    assert.ok(second.retries >= 1);
    assert.ok(second.objectsDeleted >= 1);
    assert.equal(second.objectDeleteFailures, 0);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 0);
    assert.equal(storage.objects.has(originalKey), false);

    const done = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(done.cleanupLastError, null);
  });

  it("is idempotent across multiple cleanup executions", async () => {
    const storage = new MemoryObjectStorage();
    const { session } = await readySession("Idem");
    await seedStorage(storage, session.id);
    const now = new Date();
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const a = await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.ok(a.sessionsCleaned >= 1);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 0);
    const afterFirst = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(afterFirst.status, "EXPIRED");
    assert.equal(afterFirst.cleanupLastError, null);

    const deletesBefore = storage.deleteCalls.length;
    await cleanupExpiredGuestSessions({ storage, now: () => new Date(now.getTime() + 1) });
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 0);
    // Fully cleaned sessions are not claimed again (no further deletes for this session).
    assert.ok(
      storage.deleteCalls.slice(deletesBefore).every((key) => !key.includes(session.id)),
    );
  });

  it("handles concurrent cleanup workers with leases", async () => {
    const storage = new MemoryObjectStorage();
    const { session } = await readySession("Conc");
    await seedStorage(storage, session.id);
    const now = new Date();
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const [a, b] = await Promise.all([
      cleanupExpiredGuestSessions({ storage, now: () => now }),
      cleanupExpiredGuestSessions({ storage, now: () => now }),
    ]);
    const expiredMarks = a.sessionsExpired + b.sessionsExpired;
    assert.equal(expiredMarks, 1);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 0);
    const fresh = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(fresh.status, "EXPIRED");
  });

  it("revokes grants, cancels pending email, clears sealed tokens, preserves ACCEPTED history", async () => {
    const storage = new MemoryObjectStorage();
    const pending = await readySession("MailPend");
    const accepted = await readySession("MailAcc");
    await seedStorage(storage, pending.session.id);
    await seedStorage(storage, accepted.session.id);

    const pendingGrant = await issueDeliveryGrant({ guestSessionId: pending.session.id });
    const acceptedGrant = await issueDeliveryGrant({ guestSessionId: accepted.session.id });
    const sealed = encryptSecret(pendingGrant.rawToken, secretsKey());

    await prisma.galleryEmailDelivery.create({
      data: {
        guestSessionId: pending.session.id,
        organizationId: pending.org.id,
        deliveryGrantId: pendingGrant.grant.id,
        recipientEmail: "guest@example.com",
        rawTokenEnc: sealed,
        status: "PENDING",
      },
    });
    await prisma.galleryEmailDelivery.create({
      data: {
        guestSessionId: accepted.session.id,
        organizationId: accepted.org.id,
        deliveryGrantId: acceptedGrant.grant.id,
        recipientEmail: "guest@example.com",
        rawTokenEnc: encryptSecret(acceptedGrant.rawToken, secretsKey()),
        status: "ACCEPTED",
        acceptedAt: new Date(),
        providerMessageId: "re_keep_history",
        attemptCount: 1,
      },
    });
    await prisma.guestSession.update({
      where: { id: accepted.session.id },
      data: { deliveryStatus: "SENT" },
    });

    const now = new Date();
    await prisma.guestSession.updateMany({
      where: { id: { in: [pending.session.id, accepted.session.id] } },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const result = await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.ok(result.emailsCancelled >= 1);
    assert.ok(result.grantsRevoked >= 2);

    const pendingEmail = await prisma.galleryEmailDelivery.findUniqueOrThrow({
      where: { guestSessionId: pending.session.id },
    });
    assert.equal(pendingEmail.status, "CANCELLED");
    assert.equal(pendingEmail.rawTokenEnc, null);
    assert.equal(pendingEmail.lastError, "session_expired");

    const acceptedEmail = await prisma.galleryEmailDelivery.findUniqueOrThrow({
      where: { guestSessionId: accepted.session.id },
    });
    assert.equal(acceptedEmail.status, "ACCEPTED");
    assert.equal(acceptedEmail.providerMessageId, "re_keep_history");
    assert.equal(acceptedEmail.rawTokenEnc, null);

    const acceptedSession = await prisma.guestSession.findUniqueOrThrow({
      where: { id: accepted.session.id },
    });
    assert.equal(acceptedSession.deliveryStatus, "EXPIRED");
    assert.equal(acceptedSession.status, "EXPIRED");

    // Late email token must not restore gallery access after expiry.
    await assert.rejects(
      () => resolveGallery(acceptedGrant.rawToken, { storage }),
      GalleryUnavailableError,
    );
  });

  it("never deletes verified photos before session expiry", async () => {
    const storage = new MemoryObjectStorage();
    const { session, originalKey } = await readySession("Alive");
    await seedStorage(storage, session.id);

    const now = new Date();
    // Still within retention.
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(now.getTime() + 60_000) },
    });

    await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 2);
    assert.equal(storage.objects.has(originalKey), true);
    const fresh = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(fresh.status, "COMPLETED");
    assert.notEqual(fresh.deliveryStatus, "EXPIRED");
  });

  it("cleans expired incomplete upload authorizations without touching verified photos", async () => {
    const storage = new MemoryObjectStorage();
    const live = await readySession("UpLive");
    const expired = await readySession("UpExp");
    await seedStorage(storage, live.session.id);
    await seedStorage(storage, expired.session.id);

    const abandonedKey = `photos/${expired.org.id}/${expired.session.id}/original/${"e".repeat(32)}.jpg`;
    const otherKey = `photos/${live.org.id}/${live.session.id}/original/${"f".repeat(32)}.jpg`;
    await storage.putObject({ key: abandonedKey, body: Buffer.from("partial"), contentType: "image/jpeg" });
    await storage.putObject({ key: otherKey, body: Buffer.from("other"), contentType: "image/jpeg" });

    const now = new Date();
    await prisma.guestUploadAuthorization.create({
      data: {
        guestSessionId: expired.session.id,
        photoboxId: expired.box.id,
        organizationId: expired.org.id,
        kind: "ORIGINAL",
        sequence: 99,
        objectKey: abandonedKey,
        contentType: "image/jpeg",
        expectedByteSize: 7,
        expectedSha256: createHash("sha256").update("partial").digest("hex"),
        status: "AUTHORIZED",
        expiresAt: new Date(now.getTime() - 1000),
      },
    });
    await prisma.guestUploadAuthorization.create({
      data: {
        guestSessionId: live.session.id,
        photoboxId: live.box.id,
        organizationId: live.org.id,
        kind: "ORIGINAL",
        sequence: 99,
        objectKey: otherKey,
        contentType: "image/jpeg",
        expectedByteSize: 5,
        expectedSha256: createHash("sha256").update("other").digest("hex"),
        status: "AUTHORIZED",
        expiresAt: new Date(now.getTime() - 1000),
      },
    });

    // Live session still within retention — verified photos must remain.
    await prisma.guestSession.update({
      where: { id: live.session.id },
      data: { expiresAt: new Date(now.getTime() + 3_600_000) },
    });
    await prisma.guestSession.update({
      where: { id: expired.session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });

    const uploadOnly = await cleanupExpiredUploadAuthorizations({ storage, now, batchSize: 50 });
    assert.ok(uploadOnly.authsCleaned >= 2);
    assert.equal(storage.objects.has(abandonedKey), false);
    assert.equal(storage.objects.has(otherKey), false);
    assert.ok(
      (await prisma.sessionPhoto.count({ where: { guestSessionId: live.session.id } })) >= 2,
    );

    const full = await cleanupExpiredGuestSessions({ storage, now: () => now });
    assert.ok(full.sessionsExpired >= 1);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: expired.session.id } }), 0);
    assert.ok((await prisma.sessionPhoto.count({ where: { guestSessionId: live.session.id } })) >= 2);
  });

  it("isolates cleanup across sessions and organizations", async () => {
    const storage = new MemoryObjectStorage();
    const a = await readySession("IsoA");
    const b = await readySession("IsoB");
    await seedStorage(storage, a.session.id);
    await seedStorage(storage, b.session.id);

    const now = new Date();
    await prisma.guestSession.update({
      where: { id: a.session.id },
      data: { expiresAt: new Date(now.getTime() - 1000) },
    });
    await prisma.guestSession.update({
      where: { id: b.session.id },
      data: { expiresAt: new Date(now.getTime() + 3_600_000) },
    });

    await cleanupExpiredGuestSessions({ storage, now: () => now });

    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: a.session.id } }), 0);
    assert.ok((await prisma.sessionPhoto.count({ where: { guestSessionId: b.session.id } })) >= 2);
    const aKeys = [a.originalKey, a.framedKey];
    const bKeys = [b.originalKey, b.framedKey];
    for (const key of aKeys) assert.equal(storage.objects.has(key), false);
    for (const key of bKeys) assert.equal(storage.objects.has(key), true);
    assert.ok(storage.deleteCalls.every((k) => !bKeys.includes(k)));
  });
});
