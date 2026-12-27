import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import {
  addSessionPhoto,
  completeGuestSession,
  createGuestSession,
  getPrisma,
  hashDeliveryToken,
} from "@memori-abadi/database";
import { decryptSecret, encryptSecret, parseSecretsKey } from "@memori-abadi/security";
import type { MailMessage, MailResult } from "@/lib/server/mail";
import { galleryUrlForToken, publicAppBaseUrl } from "./public-url";
import {
  enqueueGalleryEmailDelivery,
  finalizeSessionDelivery,
  processDueGalleryEmails,
  processGalleryEmailDelivery,
  requestGalleryEmailResend,
  scheduleGalleryEmailAfterCompletion,
} from "./service";
import { buildGalleryDeliveryEmail } from "./template";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const sessionIds: string[] = [];

function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  assert.ok(raw, "SECRETS_KEY required");
  return parseSecretsKey(raw);
}

function testEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    ...process.env,
    PUBLIC_BASE_URL: "https://photos.example.test",
    ...overrides,
  };
}

function mockMail(handler: (message: MailMessage) => Promise<MailResult>) {
  const sent: MailMessage[] = [];
  return {
    sent,
    send: async (message: MailMessage) => {
      sent.push(message);
      return handler(message);
    },
  };
}

async function completedSession(opts: {
  email?: string | null;
  withPhoto?: boolean;
  label?: string;
}) {
  const org = await prisma.organization.create({
    data: { name: `Mail ${randomUUID()}`, slug: `mail-${randomUUID().slice(0, 8)}` },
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
    customerEmail: opts.email === undefined ? "guest@example.com" : opts.email,
  });
  sessionIds.push(session.id);

  if (opts.withPhoto !== false) {
    await addSessionPhoto({
      guestSessionId: session.id,
      kind: "ORIGINAL",
      objectKey: `photos/${org.id}/${session.id}/original/${"d".repeat(32)}.jpg`,
      contentType: "image/jpeg",
      byteSize: 8,
      sha256: createHash("sha256").update("mail-photo").digest("hex"),
      sequence: 1,
    });
    await completeGuestSession({ guestSessionId: session.id, photoboxId: box.id });
  }

  return { org, box, session: await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } }) };
}

after(async () => {
  if (sessionIds.length) {
    await prisma.galleryEmailDelivery.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.deliveryGrant.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.sessionPhoto.deleteMany({ where: { guestSessionId: { in: sessionIds } } });
    await prisma.guestSession.deleteMany({ where: { id: { in: sessionIds } } });
  }
  if (photoboxIds.length) await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("publicAppBaseUrl / galleryUrlForToken", () => {
  it("uses the configured origin and ignores Host-like paths", () => {
    assert.equal(publicAppBaseUrl({ PUBLIC_BASE_URL: "https://memoriabadi.com/" }), "https://memoriabadi.com");
    assert.equal(
      publicAppBaseUrl({ PUBLIC_BASE_URL: "https://memoriabadi.com/api/midtrans/notification" }),
      "https://memoriabadi.com",
    );
    const url = galleryUrlForToken("abcdefghijabcdefghijabcdefghijab", {
      PUBLIC_BASE_URL: "https://memoriabadi.com",
    });
    assert.equal(url, "https://memoriabadi.com/d/abcdefghijabcdefghijabcdefghijab");
  });
});

describe("buildGalleryDeliveryEmail", () => {
  it("includes branding, private notice, expiry, and a plaintext fallback link", () => {
    const msg = buildGalleryDeliveryEmail({
      recipientEmail: "guest@example.com",
      galleryUrl: "https://photos.example.test/d/tok",
      expiresAt: new Date("2026-12-26T12:00:00.000Z"),
    });
    assert.equal(msg.to[0], "guest@example.com");
    assert.match(msg.subject, /photos are ready/i);
    assert.match(msg.text, /private/i);
    assert.match(msg.text, /48 hours/i);
    assert.match(msg.text, /https:\/\/photos\.example\.test\/d\/tok/);
    assert.ok(msg.html);
    assert.match(msg.html!, /MemoriAbadi/);
    assert.match(msg.html!, /Open your gallery/);
    assert.match(msg.html!, /48 hours/);
  });
});

describe("finalizeSessionDelivery", () => {
  it("returns a gallery URL even when customer email is missing", async () => {
    const { session } = await completedSession({ email: null });
    const deps = {
      secretsKey: secretsKey(),
      env: testEnv(),
      send: mockMail(async () => ({ ok: true, providerMessageId: "x" })).send,
    };
    const result = await finalizeSessionDelivery(session.id, deps);
    assert.ok(result.galleryUrl);
    assert.match(result.galleryUrl!, /^https:\/\/photos\.example\.test\/d\//);
    assert.equal(
      (await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } })).deliveryStatus,
      "READY",
    );
  });
});

describe("gallery email delivery", () => {
  it("sends a gallery email on successful enqueue and clears sealed tokens", async () => {
    const { session } = await completedSession({});
    const mail = mockMail(async () => ({ ok: true, providerMessageId: "re_test_1" }));
    const deps = { send: mail.send, secretsKey: secretsKey(), env: testEnv() };

    const scheduled = await scheduleGalleryEmailAfterCompletion(session.id, deps);
    assert.equal(scheduled.outcome, "enqueued");
    assert.equal(mail.sent.length, 1);
    assert.match(mail.sent[0]!.text, /https:\/\/photos\.example\.test\/d\//);
    assert.ok(mail.sent[0]!.html);

    const row = await prisma.galleryEmailDelivery.findUniqueOrThrow({
      where: { guestSessionId: session.id },
    });
    assert.equal(row.status, "ACCEPTED");
    assert.equal(row.rawTokenEnc, null);
    assert.equal(row.providerMessageId, "re_test_1");
    assert.equal(
      (await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } })).deliveryStatus,
      "SENT",
    );

    // Duplicate completion / schedule is idempotent.
    const again = await scheduleGalleryEmailAfterCompletion(session.id, deps);
    assert.equal(again.outcome, "already_accepted");
    assert.equal(mail.sent.length, 1);
  });

  it("skips missing or invalid customer email and incomplete sessions", async () => {
    const noEmail = await completedSession({ email: null });
    const badEmail = await completedSession({ email: "guest@example.com" });
    await prisma.guestSession.update({
      where: { id: badEmail.session.id },
      data: { customerEmail: "not-an-email" },
    });
    const incomplete = await completedSession({ withPhoto: false, email: "a@example.com" });
    const deps = {
      send: mockMail(async () => ({ ok: true, providerMessageId: "x" })).send,
      secretsKey: secretsKey(),
      env: testEnv(),
    };

    assert.equal((await enqueueGalleryEmailDelivery(noEmail.session.id, deps)).reason, "missing_or_invalid_email");
    assert.equal((await enqueueGalleryEmailDelivery(badEmail.session.id, deps)).reason, "missing_or_invalid_email");
    assert.equal((await enqueueGalleryEmailDelivery(incomplete.session.id, deps)).reason, "session_not_completed");
  });

  it("retries after transient provider failure without rotating the grant", async () => {
    const { session } = await completedSession({});
    let calls = 0;
    const mail = mockMail(async () => {
      calls += 1;
      if (calls === 1) return { ok: false, error: "timeout", retryable: true };
      return { ok: true, providerMessageId: "re_retry" };
    });
    const deps = { send: mail.send, secretsKey: secretsKey(), env: testEnv() };

    const enqueued = await enqueueGalleryEmailDelivery(session.id, deps);
    assert.ok(enqueued.deliveryId);
    const first = await processGalleryEmailDelivery(enqueued.deliveryId!, deps);
    assert.equal(first.outcome, "retry");

    const mid = await prisma.galleryEmailDelivery.findUniqueOrThrow({ where: { id: enqueued.deliveryId! } });
    assert.equal(mid.status, "PENDING");
    assert.ok(mid.rawTokenEnc);
    const tokenHash = hashDeliveryToken(decryptSecret(mid.rawTokenEnc!, secretsKey()));
    const grant = await prisma.deliveryGrant.findUniqueOrThrow({ where: { id: mid.deliveryGrantId } });
    assert.equal(grant.tokenHash, tokenHash);

    // Make due and succeed.
    await prisma.galleryEmailDelivery.update({
      where: { id: mid.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000) },
    });
    const second = await processGalleryEmailDelivery(mid.id, deps);
    assert.equal(second.outcome, "accepted");
    assert.equal(calls, 2);
    const done = await prisma.galleryEmailDelivery.findUniqueOrThrow({ where: { id: mid.id } });
    assert.equal(done.rawTokenEnc, null);
    assert.equal(done.deliveryGrantId, grant.id);
  });

  it("exhausts retries on persistent failures and recovers interrupted PROCESSING leases", async () => {
    const { session } = await completedSession({});
    const mail = mockMail(async () => ({ ok: false, error: "resend 503", retryable: true }));
    const deps = { send: mail.send, secretsKey: secretsKey(), env: testEnv(), now: () => new Date() };

    const enqueued = await enqueueGalleryEmailDelivery(session.id, deps);
    assert.ok(enqueued.deliveryId);

    for (let i = 0; i < 5; i++) {
      await prisma.galleryEmailDelivery.update({
        where: { id: enqueued.deliveryId! },
        data: { nextAttemptAt: new Date(Date.now() - 1000), status: "PENDING", processingUntil: null },
      });
      await processGalleryEmailDelivery(enqueued.deliveryId!, deps);
    }

    const failed = await prisma.galleryEmailDelivery.findUniqueOrThrow({ where: { id: enqueued.deliveryId! } });
    assert.equal(failed.status, "FAILED");
    // Token kept for gallery QR / resend; session stays READY so gallery is not blocked by email failure.
    assert.ok(failed.rawTokenEnc);
    assert.equal(
      (await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } })).deliveryStatus,
      "READY",
    );

    // Interrupted lease recovery via sweep.
    const { session: s2 } = await completedSession({});
    const mail2 = mockMail(async () => ({ ok: true, providerMessageId: "re_lease" }));
    const deps2 = { send: mail2.send, secretsKey: secretsKey(), env: testEnv() };
    const e2 = await enqueueGalleryEmailDelivery(s2.id, deps2);
    await prisma.galleryEmailDelivery.update({
      where: { id: e2.deliveryId! },
      data: {
        status: "PROCESSING",
        processingUntil: new Date(Date.now() - 1000),
        nextAttemptAt: new Date(Date.now() - 1000),
      },
    });
    const sweep = await processDueGalleryEmails(new Date(), deps2);
    assert.ok(sweep.accepted >= 1);
  });

  it("encrypts raw tokens at rest and never persists plaintext", async () => {
    const { session } = await completedSession({});
    const mail = mockMail(async () => ({ ok: false, error: "timeout", retryable: true }));
    const key = secretsKey();
    const deps = { send: mail.send, secretsKey: key, env: testEnv() };
    const enqueued = await enqueueGalleryEmailDelivery(session.id, deps);
    await processGalleryEmailDelivery(enqueued.deliveryId!, deps);

    const row = await prisma.galleryEmailDelivery.findUniqueOrThrow({ where: { id: enqueued.deliveryId! } });
    assert.ok(row.rawTokenEnc?.startsWith("v1:"));
    const raw = decryptSecret(row.rawTokenEnc!, key);
    assert.ok(raw.length >= 32);
    assert.equal(JSON.stringify(row).includes(raw), false);

    // Sealed value round-trips with encryptSecret format.
    const again = encryptSecret(raw, key);
    assert.equal(decryptSecret(again, key), raw);
  });

  it("isolates resend by organization and supports forced resend after acceptance", async () => {
    const a = await completedSession({});
    const b = await completedSession({});
    const mail = mockMail(async () => ({ ok: true, providerMessageId: "re_iso" }));
    const deps = { send: mail.send, secretsKey: secretsKey(), env: testEnv() };
    await scheduleGalleryEmailAfterCompletion(a.session.id, deps);

    const cross = await requestGalleryEmailResend(
      a.session.id,
      { organizationId: b.org.id, forceRotate: true },
      deps,
    );
    assert.equal(cross.reason, "organization_mismatch");

    const resent = await requestGalleryEmailResend(a.session.id, { forceRotate: true, organizationId: a.org.id }, deps);
    assert.ok(resent.outcome === "enqueued" || resent.outcome === "already_accepted" || resent.deliveryId);
    assert.ok(mail.sent.length >= 2);
  });

  it("does not issue a grant for sessions that never completed", async () => {
    const { session } = await completedSession({ withPhoto: false });
    const deps = {
      send: mockMail(async () => ({ ok: true, providerMessageId: "x" })).send,
      secretsKey: secretsKey(),
      env: testEnv(),
    };
    const result = await enqueueGalleryEmailDelivery(session.id, deps);
    assert.equal(result.outcome, "skipped");
    assert.equal(await prisma.deliveryGrant.count({ where: { guestSessionId: session.id } }), 0);
    assert.equal(await prisma.galleryEmailDelivery.count({ where: { guestSessionId: session.id } }), 0);
  });
});
