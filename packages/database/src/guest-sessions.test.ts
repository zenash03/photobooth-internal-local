import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { randomToken, sha256 } from "@memori-abadi/security";
import { getPrisma } from "./client";
import {
  addSessionPhoto,
  attachGuestSessionPayment,
  completeGuestSession,
  createDeliveryGrant,
  createGuestSession,
  guestSessionExpiresAt,
  GuestSessionError,
  GUEST_PHOTO_RETENTION_HOURS,
  isDeliveryGrantActive,
} from "./guest-sessions";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const paymentIds: string[] = [];
const sessionIds: string[] = [];

async function fixture(label = "Guest") {
  const org = await prisma.organization.create({
    data: {
      name: `${label} ${randomUUID()}`,
      slug: `guest-${randomUUID().slice(0, 8)}`,
    },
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
  return { org, box };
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

after(async () => {
  if (sessionIds.length) {
    await prisma.galleryEmailDelivery.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestUploadAuthorization.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.deliveryGrant.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.sessionPhoto.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestSession.deleteMany({ where: { id: { in: sessionIds } } });
  }
  if (paymentIds.length) await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
  if (photoboxIds.length) await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("guest sessions", () => {
  it("creates a session scoped to the photobox organization with a 48h expiresAt", async () => {
    const { org, box } = await fixture();
    const before = Date.now();
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
      customerEmail: "Guest@Example.com",
    });
    sessionIds.push(session.id);

    assert.equal(session.organizationId, org.id);
    assert.equal(session.photoboxId, box.id);
    assert.equal(session.customerEmail, "guest@example.com");
    assert.equal(session.status, "OPEN");
    assert.equal(session.deliveryStatus, "PENDING");
    const expected = guestSessionExpiresAt(session.createdAt, GUEST_PHOTO_RETENTION_HOURS).getTime();
    assert.ok(Math.abs(session.expiresAt.getTime() - expected) < 2000);
    assert.ok(session.expiresAt.getTime() - before >= GUEST_PHOTO_RETENTION_HOURS * 3600_000 - 5000);
  });

  it("rejects duplicate booth session ids on the same photobox", async () => {
    const { box } = await fixture();
    const boothSessionId = `sess-${randomUUID().slice(0, 12)}`;
    const first = await createGuestSession({ photoboxId: box.id, boothSessionId });
    sessionIds.push(first.id);
    await assert.rejects(() => createGuestSession({ photoboxId: box.id, boothSessionId }));
  });

  it("allows the same booth session id on a different photobox", async () => {
    const a = await fixture("A");
    const b = await fixture("B");
    const boothSessionId = `sess-shared-${randomUUID().slice(0, 8)}`;
    const s1 = await createGuestSession({ photoboxId: a.box.id, boothSessionId });
    const s2 = await createGuestSession({ photoboxId: b.box.id, boothSessionId });
    sessionIds.push(s1.id, s2.id);
    assert.notEqual(s1.organizationId, s2.organizationId);
  });

  it("derives organization from the photobox and isolates cross-org payment attaches", async () => {
    const a = await fixture("PayA");
    const b = await fixture("PayB");
    const foreignPayment = await makePayment(b.org.id, b.box.id);
    await assert.rejects(
      () =>
        createGuestSession({
          photoboxId: a.box.id,
          boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
          paymentId: foreignPayment.id,
        }),
      (err: unknown) => err instanceof GuestSessionError && /Payment does not belong/.test(err.message),
    );

    const ownPayment = await makePayment(a.org.id, a.box.id);
    const session = await createGuestSession({
      photoboxId: a.box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
      paymentId: ownPayment.id,
    });
    sessionIds.push(session.id);
    assert.equal(session.paymentId, ownPayment.id);

    const other = await createGuestSession({
      photoboxId: a.box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    sessionIds.push(other.id);
    await assert.rejects(
      () => attachGuestSessionPayment({ guestSessionId: other.id, paymentId: foreignPayment.id }),
      GuestSessionError,
    );
  });

  it("enforces photo sequence uniqueness per kind and unique object keys", async () => {
    const { box } = await fixture("Photo");
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    sessionIds.push(session.id);

    const first = await addSessionPhoto({
      guestSessionId: session.id,
      kind: "ORIGINAL",
      objectKey: `photos/${session.id}/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg`,
      contentType: "image/jpeg",
      byteSize: 1024,
      sha256: "a".repeat(64),
      sequence: 1,
    });
    assert.equal(first.kind, "ORIGINAL");

    await assert.rejects(
      () =>
        addSessionPhoto({
          guestSessionId: session.id,
          kind: "ORIGINAL",
          objectKey: `photos/${session.id}/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg`,
          contentType: "image/jpeg",
          byteSize: 1024,
          sha256: "b".repeat(64),
          sequence: 1,
        }),
    );

    const framed = await addSessionPhoto({
      guestSessionId: session.id,
      kind: "FRAMED",
      objectKey: `photos/${session.id}/cccccccccccccccccccccccccccccccc.png`,
      contentType: "image/png",
      byteSize: 2048,
      sha256: "c".repeat(64),
      sequence: 1,
    });
    assert.equal(framed.kind, "FRAMED");

    await assert.rejects(
      () =>
        addSessionPhoto({
          guestSessionId: session.id,
          kind: "ORIGINAL",
          objectKey: `photos/${session.id}/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg`,
          contentType: "image/jpeg",
          byteSize: 10,
          sha256: "d".repeat(64),
          sequence: 2,
        }),
    );

    await assert.rejects(
      () =>
        addSessionPhoto({
          guestSessionId: session.id,
          kind: "ORIGINAL",
          objectKey: `photos/${session.id}/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.jpg`,
          contentType: "application/pdf",
          byteSize: 10,
          sha256: "e".repeat(64),
          sequence: 2,
        }),
      GuestSessionError,
    );
  });

  it("stores only delivery token hashes and enforces uniqueness, expiry, and revocation", async () => {
    const { box } = await fixture("Grant");
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    sessionIds.push(session.id);

    const raw = randomToken(32);
    const grant = await createDeliveryGrant({ guestSessionId: session.id, rawToken: raw });
    assert.equal(grant.tokenHash, sha256(raw));
    assert.equal(JSON.stringify(grant).includes(raw), false);
    assert.equal(isDeliveryGrantActive(grant), true);

    await assert.rejects(() => createDeliveryGrant({ guestSessionId: session.id, rawToken: raw }));

    const expired = await createDeliveryGrant({
      guestSessionId: session.id,
      rawToken: randomToken(32),
      expiresAt: new Date(Date.now() + 60_000),
    });
    await prisma.deliveryGrant.update({
      where: { id: expired.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expiredRow = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: expired.id } });
    assert.equal(isDeliveryGrantActive(expiredRow), false);

    const revoked = await createDeliveryGrant({
      guestSessionId: session.id,
      rawToken: randomToken(32),
    });
    await prisma.deliveryGrant.update({
      where: { id: revoked.id },
      data: { revokedAt: new Date() },
    });
    const revokedRow = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: revoked.id } });
    assert.equal(isDeliveryGrantActive(revokedRow), false);
  });

  it("keeps guest sessions when a payment is deleted and restricts photobox deletion while sessions exist", async () => {
    const { box } = await fixture("Cascade");
    const payment = await makePayment(box.organizationId, box.id);
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
      paymentId: payment.id,
    });
    sessionIds.push(session.id);
    await addSessionPhoto({
      guestSessionId: session.id,
      kind: "ORIGINAL",
      objectKey: `photos/${session.id}/ffffffffffffffffffffffffffffffff.jpg`,
      contentType: "image/jpeg",
      byteSize: 11,
      sha256: "f".repeat(64),
      sequence: 1,
    });

    await prisma.payment.delete({ where: { id: payment.id } });
    paymentIds.splice(paymentIds.indexOf(payment.id), 1);
    const afterPaymentDelete = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(afterPaymentDelete.paymentId, null);
    assert.equal(await prisma.sessionPhoto.count({ where: { guestSessionId: session.id } }), 1);

    await assert.rejects(() => prisma.photobox.delete({ where: { id: box.id } }));
  });

  it("completes a session only when required verified photos exist", async () => {
    const { box } = await fixture("Complete");
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    sessionIds.push(session.id);

    await assert.rejects(
      () => completeGuestSession({ guestSessionId: session.id, photoboxId: box.id }),
      GuestSessionError,
    );

    await addSessionPhoto({
      guestSessionId: session.id,
      kind: "ORIGINAL",
      objectKey: `photos/${session.id}/cccccccccccccccccccccccccccccccc.jpg`,
      contentType: "image/jpeg",
      byteSize: 4,
      sha256: "c".repeat(64),
      sequence: 1,
    });

    const completed = await completeGuestSession({ guestSessionId: session.id, photoboxId: box.id });
    assert.equal(completed.status, "COMPLETED");
    assert.ok(completed.completedAt);
    assert.equal(completed.deliveryStatus, "READY");
  });

  it("deletes photos and grants when the guest session is deleted", async () => {
    const { box } = await fixture("Delete");
    const session = await createGuestSession({
      photoboxId: box.id,
      boothSessionId: `sess-${randomUUID().slice(0, 12)}`,
    });
    const photo = await addSessionPhoto({
      guestSessionId: session.id,
      kind: "FRAMED",
      objectKey: `photos/${session.id}/11111111111111111111111111111111.png`,
      contentType: "image/png",
      byteSize: 9,
      sha256: "1".repeat(64),
      sequence: 1,
    });
    const grant = await createDeliveryGrant({
      guestSessionId: session.id,
      rawToken: randomToken(32),
    });

    await prisma.guestSession.delete({ where: { id: session.id } });
    assert.equal(await prisma.sessionPhoto.findUnique({ where: { id: photo.id } }), null);
    assert.equal(await prisma.deliveryGrant.findUnique({ where: { id: grant.id } }), null);
  });
});
