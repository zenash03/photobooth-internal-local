import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { after, describe, it } from "node:test";
import {
  addSessionPhoto,
  completeGuestSession,
  createGuestSession,
  getPrisma,
  hashDeliveryToken,
  issueDeliveryGrant,
  recordDeliveryGrantAccess,
  revokeDeliveryGrant,
} from "@memori-abadi/database";
import type {
  GetObjectResult,
  ObjectStorage,
  PutObjectInput,
  PutObjectResult,
  SignedUrlResult,
  StorageObjectMetadata,
} from "@memori-abadi/storage";
import { StorageNotFoundError } from "@memori-abadi/storage";
import { GALLERY_SIGNED_URL_TTL_SECONDS, GALLERY_UNAVAILABLE_MESSAGE } from "./constants";
import { GalleryUnavailableError } from "./errors";
import {
  assertGalleryAccess,
  resolveGallery,
  resolveGalleryArchive,
  resolveGalleryPhotoDownload,
  resolveGalleryPhotoStream,
} from "./service";
import { buildStoreZip, crc32 } from "./zip";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const sessionIds: string[] = [];

class MemoryObjectStorage implements ObjectStorage {
  readonly bucket = "gallery-test";
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  lastDownload?: { key: string; expiresInSeconds?: number; disposition?: string };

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

  async createDownloadUrl(input: {
    key: string;
    expiresInSeconds?: number;
    responseContentType?: string;
    responseContentDisposition?: string;
  }): Promise<SignedUrlResult> {
    this.lastDownload = { key: input.key };
    if (input.expiresInSeconds !== undefined) this.lastDownload.expiresInSeconds = input.expiresInSeconds;
    if (input.responseContentDisposition !== undefined) {
      this.lastDownload.disposition = input.responseContentDisposition;
    }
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

async function readySession(label = "Gal") {
  const org = await prisma.organization.create({
    data: { name: `${label} ${randomUUID()}`, slug: `gal-${randomUUID().slice(0, 8)}` },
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
  });
  sessionIds.push(session.id);
  await addSessionPhoto({
    guestSessionId: session.id,
    kind: "ORIGINAL",
    objectKey: `photos/${org.id}/${session.id}/original/${"a".repeat(32)}.jpg`,
    contentType: "image/jpeg",
    byteSize: 12,
    sha256: createHash("sha256").update("photo-bytes").digest("hex"),
    sequence: 1,
  });
  await addSessionPhoto({
    guestSessionId: session.id,
    kind: "FRAMED",
    objectKey: `photos/${org.id}/${session.id}/framed/${"b".repeat(32)}.png`,
    contentType: "image/png",
    byteSize: 20,
    sha256: createHash("sha256").update("framed-bytes").digest("hex"),
    sequence: 1,
  });
  await completeGuestSession({ guestSessionId: session.id, photoboxId: box.id });
  return { org, box, session };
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

describe("delivery grant issuance", () => {
  it("issues a hashed token once and blocks duplicate active grants unless rotated", async () => {
    const { session } = await readySession("Issue");
    const first = await issueDeliveryGrant({ guestSessionId: session.id });
    assert.ok(first.rawToken.length >= 32);
    assert.equal(first.grant.tokenHash, hashDeliveryToken(first.rawToken));
    assert.equal(first.grant.tokenHash.includes(first.rawToken), false);

    await assert.rejects(
      () => issueDeliveryGrant({ guestSessionId: session.id }),
      (err: unknown) => err instanceof Error && /Active delivery grant already exists/.test(err.message),
    );

    const rotated = await issueDeliveryGrant({ guestSessionId: session.id, rotate: true });
    assert.notEqual(rotated.rawToken, first.rawToken);
    const old = await prisma.deliveryGrant.findUnique({ where: { id: first.grant.id } });
    assert.ok(old?.revokedAt);

    await revokeDeliveryGrant({ grantId: rotated.grant.id });
    const revoked = await prisma.deliveryGrant.findUnique({ where: { id: rotated.grant.id } });
    assert.ok(revoked?.revokedAt);
  });

  it("atomically increments accessCount under concurrent updates", async () => {
    const { session } = await readySession("Access");
    const { grant } = await issueDeliveryGrant({ guestSessionId: session.id });
    await Promise.all(Array.from({ length: 20 }, () => recordDeliveryGrantAccess(grant.id)));
    const row = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: grant.id } });
    assert.equal(row.accessCount, 20);
    assert.ok(row.lastAccessedAt);
  });
});

describe("public gallery service", () => {
  it("resolves a completed session gallery with short-lived signed URLs", async () => {
    const storage = new MemoryObjectStorage();
    const { org, session } = await readySession("Ok");
    const { grant, rawToken } = await issueDeliveryGrant({ guestSessionId: session.id });

    for (const photo of await prisma.sessionPhoto.findMany({ where: { guestSessionId: session.id } })) {
      await storage.putObject({
        key: photo.objectKey,
        body: Buffer.from("x"),
        contentType: photo.contentType,
      });
    }

    const gallery = await resolveGallery(rawToken, { storage });
    assert.equal(gallery.photos.length, 2);
    assert.equal(gallery.originalCount, 1);
    assert.equal(gallery.framedCount, 1);
    assert.ok(gallery.createdAt);
    assert.ok(gallery.archivePath.includes("/archive"));
    assert.ok(gallery.photos.every((p) => p.viewUrl.startsWith("https://storage.test/download/")));
    assert.ok(gallery.photos.every((p) => p.downloadPath.includes("/api/d/")));
    assert.ok(gallery.photos.every((p) => p.mediaPath.endsWith("/media")));
    assert.equal(storage.lastDownload?.expiresInSeconds, GALLERY_SIGNED_URL_TTL_SECONDS);
    // Public view fields must not surface internal identifiers as first-class data.
    assert.equal("organizationId" in gallery, false);
    assert.equal("photoboxId" in gallery, false);
    assert.equal("objectKey" in gallery, false);
    assert.ok(gallery.photos.every((p) => !("objectKey" in p) && !("organizationId" in p)));
    void org;
    void session;

    const after = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: grant.id } });
    assert.equal(after.accessCount, 1);

    const skip = await resolveGallery(rawToken, { storage, recordAccess: false });
    assert.equal(skip.photos.length, 2);
    const still = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: grant.id } });
    assert.equal(still.accessCount, 1);
  });

  it("uses the same unavailable message for invalid, expired, and revoked tokens", async () => {
    const storage = new MemoryObjectStorage();
    const { session } = await readySession("Deny");
    const { grant, rawToken } = await issueDeliveryGrant({ guestSessionId: session.id });
    for (const photo of await prisma.sessionPhoto.findMany({ where: { guestSessionId: session.id } })) {
      await storage.putObject({ key: photo.objectKey, body: Buffer.from("x"), contentType: photo.contentType });
    }

    const cases: Array<() => Promise<unknown>> = [
      () => resolveGallery("not-a-real-token-xxxxxxxxxxxx", { storage }),
      () => resolveGallery("a".repeat(43), { storage }),
    ];

    await revokeDeliveryGrant({ grantId: grant.id });
    cases.push(() => resolveGallery(rawToken, { storage }));

    const { session: s2 } = await readySession("Exp");
    const expired = await issueDeliveryGrant({
      guestSessionId: s2.id,
      expiresAt: new Date(Date.now() + 60_000),
    });
    await prisma.deliveryGrant.update({
      where: { id: expired.grant.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    cases.push(() => resolveGallery(expired.rawToken, { storage }));

    for (const run of cases) {
      await assert.rejects(run, (err: unknown) => {
        return err instanceof GalleryUnavailableError && err.message === GALLERY_UNAVAILABLE_MESSAGE;
      });
    }
  });

  it("rejects incomplete sessions and expired retention even with a valid grant", async () => {
    const storage = new MemoryObjectStorage();
    const org = await prisma.organization.create({
      data: { name: `Open ${randomUUID()}`, slug: `go-${randomUUID().slice(0, 8)}` },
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
    const open = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    sessionIds.push(open.id);
    await addSessionPhoto({
      guestSessionId: open.id,
      kind: "ORIGINAL",
      objectKey: `photos/${org.id}/${open.id}/original/${"c".repeat(32)}.jpg`,
      contentType: "image/jpeg",
      byteSize: 4,
      sha256: "c".repeat(64),
      sequence: 1,
    });
    // Grant can be created while OPEN (email later), but gallery must require COMPLETED.
    const { rawToken } = await issueDeliveryGrant({ guestSessionId: open.id });
    await assert.rejects(
      () => resolveGallery(rawToken, { storage }),
      GalleryUnavailableError,
    );

    const { session } = await readySession("Ret");
    const issued = await issueDeliveryGrant({ guestSessionId: session.id });
    await prisma.guestSession.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await assert.rejects(
      () => resolveGallery(issued.rawToken, { storage }),
      GalleryUnavailableError,
    );
  });

  it("blocks cross-session photo downloads", async () => {
    const storage = new MemoryObjectStorage();
    const a = await readySession("A");
    const b = await readySession("B");
    const grantA = await issueDeliveryGrant({ guestSessionId: a.session.id });
    const photosB = await prisma.sessionPhoto.findMany({ where: { guestSessionId: b.session.id } });
    for (const photo of [
      ...(await prisma.sessionPhoto.findMany({ where: { guestSessionId: a.session.id } })),
      ...photosB,
    ]) {
      await storage.putObject({ key: photo.objectKey, body: Buffer.from("x"), contentType: photo.contentType });
    }

    await assert.rejects(
      () => resolveGalleryPhotoDownload(grantA.rawToken, photosB[0]!.id, { storage }),
      GalleryUnavailableError,
    );

    const own = await prisma.sessionPhoto.findFirstOrThrow({
      where: { guestSessionId: a.session.id, kind: "ORIGINAL" },
    });
    const file = await resolveGalleryPhotoDownload(grantA.rawToken, own.id, { storage });
    assert.ok(file.url.startsWith("https://storage.test/download/"));
    assert.ok(storage.lastDownload?.disposition?.includes("attachment"));
  });

  it("assertGalleryAccess rejects mismatched session ids", () => {
    const now = new Date();
    assert.throws(
      () =>
        assertGalleryAccess(
          {
            guestSessionId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
            expiresAt: new Date(now.getTime() + 60_000),
            revokedAt: null,
          },
          {
            id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
            status: "COMPLETED",
            deliveryStatus: "READY",
            expiresAt: new Date(now.getTime() + 60_000),
            photos: [{ id: "p1" }],
          },
          now,
        ),
      GalleryUnavailableError,
    );
  });

  it("streams a photo and builds a zip archive without exposing object keys", async () => {
    const storage = new MemoryObjectStorage();
    const { session } = await readySession("Zip");
    const { rawToken } = await issueDeliveryGrant({ guestSessionId: session.id });
    for (const photo of await prisma.sessionPhoto.findMany({ where: { guestSessionId: session.id } })) {
      await storage.putObject({
        key: photo.objectKey,
        body: Buffer.from(`body-${photo.kind}-${photo.sequence}`),
        contentType: photo.contentType,
      });
    }

    const photos = await prisma.sessionPhoto.findMany({ where: { guestSessionId: session.id } });
    const first = photos[0]!;
    const stream = await resolveGalleryPhotoStream(rawToken, first.id, "inline", { storage });
    assert.equal(stream.contentType, first.contentType);
    assert.equal(stream.disposition, "inline");
    assert.equal("objectKey" in stream, false);

    const archive = await resolveGalleryArchive(rawToken, { storage });
    assert.ok(archive.zip.byteLength > 64);
    assert.equal(archive.filename, "memori-abadi-photos.zip");
    // ZIP local file header signature
    assert.equal(archive.zip.readUInt32LE(0), 0x04034b50);
  });
});

describe("store zip", () => {
  it("embeds uncompressed payloads with a valid CRC", async () => {
    const payload = Buffer.from("hello-gallery");
    const zip = await buildStoreZip([{ filename: "a.jpg", body: payload }]);
    assert.equal(zip.readUInt32LE(0), 0x04034b50);
    assert.equal(crc32(payload), zip.readUInt32LE(14));
  });
});
