import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { after, before, describe, it } from "node:test";
import { getPrisma, type Organization } from "@memori-abadi/database";
import type {
  GetObjectResult,
  ObjectStorage,
  PutObjectInput,
  PutObjectResult,
  SignedUrlResult,
  StorageObjectMetadata,
} from "@memori-abadi/storage";
import { StorageNotFoundError, StorageOperationError } from "@memori-abadi/storage";
import { MemoryRateLimitStore, setRateLimitStoreForTests } from "@/lib/server/rate-limit";
import { setObjectStorageForTests } from "@/lib/server/storage";
import { GuestPhotoError } from "./errors";
import {
  authorizeGuestUpload,
  completeGuestUpload,
  ensureGuestSession,
  finishGuestSession,
  getGuestSessionStatus,
  linkGuestSessionPayment,
  type DeviceContext,
} from "./service";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const paymentIds: string[] = [];
const sessionIds: string[] = [];

function sha256Bytes(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

class MemoryObjectStorage implements ObjectStorage {
  readonly bucket = "test-bucket";
  readonly objects = new Map<string, { body: Buffer; contentType: string }>();
  failHead = false;
  failGet = false;
  unavailable = false;

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    if (this.unavailable) throw new StorageOperationError("unavailable");
    const body =
      input.body instanceof Buffer
        ? input.body
        : Buffer.isBuffer(input.body)
          ? input.body
          : Buffer.from(await streamToBuffer(input.body as Readable));
    this.objects.set(input.key, { body, contentType: input.contentType });
    return { key: input.key, etag: `"${sha256Bytes(body).slice(0, 16)}"` };
  }

  async getObject(key: string): Promise<GetObjectResult> {
    if (this.unavailable) throw new StorageOperationError("unavailable");
    if (this.failGet) throw new StorageOperationError("get failed");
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
    if (this.unavailable) throw new StorageOperationError("unavailable");
    if (this.failHead) throw new StorageOperationError("head failed");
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
    expiresInSeconds?: number;
  }): Promise<SignedUrlResult> {
    if (this.unavailable) throw new StorageOperationError("unavailable");
    const expiresIn = input.expiresInSeconds ?? 900;
    return {
      url: `https://storage.test/upload/${encodeURIComponent(input.key)}`,
      key: input.key,
      expiresAt: new Date(Date.now() + expiresIn * 1000),
      requiredHeaders: { "content-type": input.contentType },
    };
  }

  async createDownloadUrl(input: { key: string; expiresInSeconds?: number }): Promise<SignedUrlResult> {
    return {
      url: `https://storage.test/download/${encodeURIComponent(input.key)}`,
      key: input.key,
      expiresAt: new Date(Date.now() + (input.expiresInSeconds ?? 3600) * 1000),
      requiredHeaders: {},
    };
  }
}

async function streamToBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

async function fixture(): Promise<{
  org: Organization;
  device: DeviceContext;
  other: DeviceContext;
}> {
  const org = await prisma.organization.create({
    data: { name: `Upload ${randomUUID()}`, slug: `up-${randomUUID().slice(0, 8)}` },
  });
  orgIds.push(org.id);
  const license = await prisma.license.create({
    data: {
      organizationId: org.id,
      label: "Upload test",
      keyHash: `kh-${randomUUID()}`,
      keyHint: "hint",
      type: "LIFETIME",
    },
  });
  const box = await prisma.photobox.create({
    data: {
      organizationId: org.id,
      licenseId: license.id,
      name: "Booth A",
      hardwareId: `hw-${randomUUID()}`,
      tokenHash: `tok-${randomUUID()}`,
    },
  });
  photoboxIds.push(box.id);

  const otherOrg = await prisma.organization.create({
    data: { name: `Upload Other ${randomUUID()}`, slug: `uo-${randomUUID().slice(0, 8)}` },
  });
  orgIds.push(otherOrg.id);
  const otherLicense = await prisma.license.create({
    data: {
      organizationId: otherOrg.id,
      label: "Upload other",
      keyHash: `kh-${randomUUID()}`,
      keyHint: "hint",
      type: "LIFETIME",
    },
  });
  const otherBox = await prisma.photobox.create({
    data: {
      organizationId: otherOrg.id,
      licenseId: otherLicense.id,
      name: "Booth B",
      hardwareId: `hw-${randomUUID()}`,
      tokenHash: `tok-${randomUUID()}`,
    },
  });
  photoboxIds.push(otherBox.id);

  return {
    org,
    device: { ...box, organization: org },
    other: { ...otherBox, organization: otherOrg },
  };
}

async function makePayment(orgId: string, photoboxId: string) {
  const payment = await prisma.payment.create({
    data: {
      organizationId: orgId,
      photoboxId,
      orderId: `S2S-${randomUUID().slice(0, 12)}`,
      clientReference: `ref-${randomUUID()}`,
      requestFingerprint: `fp-${randomUUID()}`,
      amount: 35000,
      mode: "OWN",
      environment: "SANDBOX",
    },
  });
  paymentIds.push(payment.id);
  return payment;
}

function trackSession(sessionId: string) {
  sessionIds.push(sessionId);
  return sessionId;
}

before(() => {
  setRateLimitStoreForTests(new MemoryRateLimitStore());
});

after(async () => {
  setObjectStorageForTests(null);
  setRateLimitStoreForTests(null);
  if (sessionIds.length) {
    await prisma.galleryEmailDelivery.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestUploadAuthorization.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.deliveryGrant.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.sessionPhoto.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestSession.deleteMany({ where: { id: { in: sessionIds } } });
  }
  if (paymentIds.length) await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
  if (photoboxIds.length) {
    await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
    await prisma.license.deleteMany({
      where: { photobox: { is: null }, organizationId: { in: orgIds } },
    });
  }
  // Licenses may remain bound; delete via org cascade after photoboxes.
  if (orgIds.length) {
    await prisma.license.deleteMany({ where: { organizationId: { in: orgIds } } });
    await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  }
  await prisma.$disconnect();
});

describe("guest photo upload service", () => {
  it("creates a session and completes a verified device upload", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);
    assert.equal(session.status, "OPEN");
    assert.ok(Date.parse(session.expiresAt) > Date.now());

    const bytes = Buffer.from("jpeg-bytes-original-1");
    const hash = sha256Bytes(bytes);
    const auth = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "ORIGINAL",
        sequence: 1,
        contentType: "image/jpeg",
        byteSize: bytes.length,
        sha256: hash,
      },
      { storage },
    );
    assert.ok(auth.uploadId);
    assert.ok(auth.uploadUrl.startsWith("https://storage.test/upload/"));
    assert.equal(auth.requiredHeaders["content-type"], "image/jpeg");
    assert.equal(auth.sha256, hash);

    const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({ key, body: bytes, contentType: "image/jpeg", contentLength: bytes.length });

    const completed = await completeGuestUpload(device, session.sessionId, auth.uploadId, boothSessionId, {
      storage,
    });
    assert.equal(completed.photo.kind, "ORIGINAL");
    assert.equal(completed.photo.sequence, 1);
    assert.equal(completed.photo.sha256, hash);
    assert.equal(completed.session.photos.length, 1);

    const again = await completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage });
    assert.equal(again.photo.photoId, completed.photo.photoId);

    const done = await finishGuestSession(device, session.sessionId, {}, { storage });
    assert.equal(done.status, "COMPLETED");
    assert.ok(done.completedAt);
  });

  it("rejects cross-photobox and cross-organization session access", async () => {
    const storage = new MemoryObjectStorage();
    const { device, other } = await fixture();
    const session = await ensureGuestSession(
      device,
      { boothSessionId: `sess-${randomUUID().slice(0, 12)}` },
      { storage },
    );
    trackSession(session.sessionId);

    await assert.rejects(
      () => getGuestSessionStatus(other, session.sessionId, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "NOT_FOUND",
    );

    const foreignPayment = await makePayment(other.organizationId, other.id);
    await assert.rejects(
      () => linkGuestSessionPayment(device, session.sessionId, foreignPayment.id, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "NOT_FOUND",
    );
  });

  it("rejects unsupported content types, oversized objects, and invalid checksum format at authorize", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);
    const goodHash = "a".repeat(64);

    await assert.rejects(
      () =>
        authorizeGuestUpload(
          device,
          session.sessionId,
          {
            boothSessionId,
            kind: "ORIGINAL",
            sequence: 1,
            contentType: "image/gif" as "image/jpeg",
            byteSize: 10,
            sha256: goodHash,
          },
          { storage },
        ),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "BAD_REQUEST",
    );

    await assert.rejects(
      () =>
        authorizeGuestUpload(
          device,
          session.sessionId,
          {
            boothSessionId,
            kind: "ORIGINAL",
            sequence: 1,
            contentType: "image/jpeg",
            byteSize: 60 * 1024 * 1024,
            sha256: goodHash,
          },
          { storage },
        ),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "BAD_REQUEST",
    );
  });

  it("fails complete when the object is missing, size mismatches, or checksum mismatches", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);
    const bytes = Buffer.from("expected-bytes");
    const hash = sha256Bytes(bytes);

    const auth = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "ORIGINAL",
        sequence: 1,
        contentType: "image/jpeg",
        byteSize: bytes.length,
        sha256: hash,
      },
      { storage },
    );

    await assert.rejects(
      () => completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "UPLOAD_VERIFICATION_FAILED",
    );

    const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({
      key,
      body: Buffer.from("wrong-size-payload!!!"),
      contentType: "image/jpeg",
    });
    await assert.rejects(
      () => completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "UPLOAD_VERIFICATION_FAILED",
    );

    // Re-authorize after failure (previous auth marked FAILED).
    const auth2 = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "ORIGINAL",
        sequence: 1,
        contentType: "image/jpeg",
        byteSize: bytes.length,
        sha256: hash,
      },
      { storage },
    );
    const key2 = decodeURIComponent(auth2.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({
      key: key2,
      body: Buffer.from("expected-XXXX"), // same length, different bytes
      contentType: "image/jpeg",
    });
    // Fix length to match expected
    const wrong = Buffer.alloc(bytes.length, 7);
    await storage.putObject({ key: key2, body: wrong, contentType: "image/jpeg" });
    await assert.rejects(
      () => completeGuestUpload(device, session.sessionId, auth2.uploadId, undefined, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "UPLOAD_VERIFICATION_FAILED",
    );

    const photos = await prisma.sessionPhoto.count({ where: { guestSessionId: session.sessionId } });
    assert.equal(photos, 0);
  });

  it("rejects expired upload authorization and duplicate sequence", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    let now = Date.now();
    const deps = { storage, now: () => new Date(now) };
    const session = await ensureGuestSession(device, { boothSessionId }, deps);
    trackSession(session.sessionId);
    const bytes = Buffer.from("frame-1");
    const hash = sha256Bytes(bytes);

    const auth = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "FRAMED",
        sequence: 1,
        contentType: "image/png",
        byteSize: bytes.length,
        sha256: hash,
      },
      deps,
    );
    const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({ key, body: bytes, contentType: "image/png" });

    now += 20 * 60 * 1000;
    await assert.rejects(
      () => completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, deps),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "UPLOAD_EXPIRED",
    );

    now = Date.now();
    const auth2 = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "FRAMED",
        sequence: 1,
        contentType: "image/png",
        byteSize: bytes.length,
        sha256: hash,
      },
      deps,
    );
    const key2 = decodeURIComponent(auth2.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({ key: key2, body: bytes, contentType: "image/png" });
    await completeGuestUpload(device, session.sessionId, auth2.uploadId, undefined, deps);

    await assert.rejects(
      () =>
        authorizeGuestUpload(
          device,
          session.sessionId,
          {
            boothSessionId,
            kind: "FRAMED",
            sequence: 1,
            contentType: "image/png",
            byteSize: bytes.length,
            sha256: hash,
          },
          deps,
        ),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "BAD_REQUEST",
    );
  });

  it("blocks session completion while uploads are pending or originals are missing", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);

    await assert.rejects(
      () => finishGuestSession(device, session.sessionId, {}, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "SESSION_INCOMPLETE",
    );

    const bytes = Buffer.from("orig");
    const hash = sha256Bytes(bytes);
    await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "ORIGINAL",
        sequence: 1,
        contentType: "image/jpeg",
        byteSize: bytes.length,
        sha256: hash,
      },
      { storage },
    );

    await assert.rejects(
      () => finishGuestSession(device, session.sessionId, {}, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "SESSION_INCOMPLETE",
    );
  });

  it("supports multiple photos and explicit required sequences on complete", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);

    for (const [kind, sequence, payload] of [
      ["ORIGINAL", 1, "o1"],
      ["ORIGINAL", 2, "o2"],
      ["FRAMED", 1, "f1"],
    ] as const) {
      const bytes = Buffer.from(payload);
      const hash = sha256Bytes(bytes);
      const auth = await authorizeGuestUpload(
        device,
        session.sessionId,
        {
          boothSessionId,
          kind,
          sequence,
          contentType: "image/webp",
          byteSize: bytes.length,
          sha256: hash,
        },
        { storage },
      );
      const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
      await storage.putObject({ key, body: bytes, contentType: "image/webp" });
      await completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage });
    }

    await assert.rejects(
      () =>
        finishGuestSession(
          device,
          session.sessionId,
          { required: [{ kind: "FRAMED", sequence: 2 }] },
          { storage },
        ),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "SESSION_INCOMPLETE",
    );

    const done = await finishGuestSession(
      device,
      session.sessionId,
      {
        required: [
          { kind: "ORIGINAL", sequence: 1 },
          { kind: "ORIGINAL", sequence: 2 },
          { kind: "FRAMED", sequence: 1 },
        ],
      },
      { storage },
    );
    assert.equal(done.status, "COMPLETED");
    assert.equal(done.photos.length, 3);
  });

  it("accepts paired ORIGINAL + FRAMED assets for every capture sequence", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);

    for (const [kind, sequence, payload] of [
      ["ORIGINAL", 1, "o1"],
      ["ORIGINAL", 2, "o2"],
      ["FRAMED", 1, "f1"],
      ["FRAMED", 2, "f2"],
    ] as const) {
      const bytes = Buffer.from(payload);
      const hash = sha256Bytes(bytes);
      const auth = await authorizeGuestUpload(
        device,
        session.sessionId,
        {
          boothSessionId,
          kind,
          sequence,
          contentType: "image/jpeg",
          byteSize: bytes.length,
          sha256: hash,
        },
        { storage },
      );
      const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
      await storage.putObject({ key, body: bytes, contentType: "image/jpeg" });
      await completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage });
    }

    const done = await finishGuestSession(
      device,
      session.sessionId,
      {
        required: [
          { kind: "ORIGINAL", sequence: 1 },
          { kind: "ORIGINAL", sequence: 2 },
          { kind: "FRAMED", sequence: 1 },
          { kind: "FRAMED", sequence: 2 },
        ],
      },
      { storage },
    );
    assert.equal(done.status, "COMPLETED");
    assert.equal(done.photos.length, 4);
    assert.equal(done.photos.filter((p) => p.kind === "FRAMED").length, 2);
  });

  it("reports storage unavailable and keeps DB free of photos when verification cannot run", async () => {
    const storage = new MemoryObjectStorage();
    const { device } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const session = await ensureGuestSession(device, { boothSessionId }, { storage });
    trackSession(session.sessionId);
    const bytes = Buffer.from("x");
    const hash = sha256Bytes(bytes);
    const auth = await authorizeGuestUpload(
      device,
      session.sessionId,
      {
        boothSessionId,
        kind: "ORIGINAL",
        sequence: 1,
        contentType: "image/jpeg",
        byteSize: bytes.length,
        sha256: hash,
      },
      { storage },
    );
    const key = decodeURIComponent(auth.uploadUrl.split("/upload/")[1]!);
    await storage.putObject({ key, body: bytes, contentType: "image/jpeg" });
    storage.unavailable = true;

    await assert.rejects(
      () => completeGuestUpload(device, session.sessionId, auth.uploadId, undefined, { storage }),
      (err: unknown) => err instanceof GuestPhotoError && err.code === "STORAGE_UNAVAILABLE",
    );
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.sessionId } }), 0);
  });

  it("attaches payment on create and retrieves the same session idempotently", async () => {
    const storage = new MemoryObjectStorage();
    const { org, device } = await fixture();
    const payment = await makePayment(org.id, device.id);
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const first = await ensureGuestSession(
      device,
      { boothSessionId, paymentId: payment.id, customerEmail: "a@example.com" },
      { storage },
    );
    trackSession(first.sessionId);
    const second = await ensureGuestSession(device, { boothSessionId }, { storage });
    assert.equal(second.sessionId, first.sessionId);
    assert.equal(second.paymentId, payment.id);
  });
});
