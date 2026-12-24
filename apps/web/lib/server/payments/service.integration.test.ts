import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { getPrisma, type Organization, type Photobox } from "@memori-abadi/database";
import { encryptSecret, parseSecretsKey } from "@memori-abadi/security";
import {
  applyStatus,
  cancelPayment,
  createPayment,
  currentStatus,
  findPaymentByOrderId,
  getDevicePayment,
  refreshFromMidtrans,
  toView,
  type PaymentMidtransPort,
} from "./service";
import { PaymentConflictError, paymentRequestFingerprint } from "./payment-retry";
import {
  credentialsFor,
  credentialsForPayment,
  MidtransError,
  midtransNotificationSignature,
  PaymentNotConfiguredError,
  PaymentQrUnavailableError,
  type MidtransCredentials,
  type MidtransTransaction,
} from "./midtrans";
import { handleMidtransNotification } from "./notification";
import { classifyPhotoboxForPayments } from "./device-payment-auth";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const paymentIds: string[] = [];

function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  assert.ok(raw, "SECRETS_KEY required for payment integration tests");
  return parseSecretsKey(raw);
}

function encKey(plain: string): string {
  return encryptSecret(plain, secretsKey());
}

function creds(
  environment: "SANDBOX" | "PRODUCTION" = "SANDBOX",
  serverKey = "SB-test-key",
  signatureSecret: string | null = null,
): MidtransCredentials {
  return { serverKey, environment, signatureSecret };
}

function pendingTx(orderId: string, amount = 35000): MidtransTransaction {
  return {
    transaction_status: "pending",
    order_id: orderId,
    gross_amount: String(amount),
    transaction_id: `tx-${orderId}`,
    qr_string: `QR-${orderId}`,
    actions: [{ name: "generate-qr-code", method: "GET", url: `https://example.test/qr/${orderId}` }],
    expiry_time: "2099-01-01 12:00:00",
  };
}

function paidTx(orderId: string, amount = 35000): MidtransTransaction {
  return {
    transaction_status: "settlement",
    order_id: orderId,
    gross_amount: String(amount),
    transaction_id: `tx-${orderId}`,
    settlement_time: "2026-06-16 12:00:00",
  };
}

async function fixture(
  environment: "SANDBOX" | "PRODUCTION" = "SANDBOX",
): Promise<{
  org: Organization;
  device: Photobox & { organization: Organization };
  keyPlain: string;
  sigPlain: string;
}> {
  const keyPlain = environment === "SANDBOX" ? `SB-${randomUUID()}` : `PROD-${randomUUID()}`;
  const sigPlain = `sig-${randomUUID()}`;
  const org = await prisma.organization.create({
    data: {
      name: `Pay Test ${randomUUID()}`,
      slug: `pay-${randomUUID().slice(0, 8)}`,
      paymentMode: "OWN",
      midtransEnvironment: environment,
      midtransServerKeyEnc: encKey(keyPlain),
      midtransServerKeyHint: keyPlain.slice(-4),
      midtransSignatureSecretEnc: encKey(sigPlain),
      midtransSignatureSecretHint: sigPlain.slice(-4),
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
  return { org, device: { ...box, organization: org }, keyPlain, sigPlain };
}

function mockPort(overrides: Partial<PaymentMidtransPort> = {}): PaymentMidtransPort {
  return {
    credentialsFor: (o) => {
      assert.ok(o.midtransServerKeyEnc);
      return { serverKey: "live-from-org", environment: o.midtransEnvironment, signatureSecret: null };
    },
    credentialsForPayment: (p) => {
      if (p.mode === "OWN" && !p.midtransServerKeyEnc) throw new PaymentNotConfiguredError("missing snapshot");
      return creds(p.environment, "snap-from-payment");
    },
    newOrderId: () => `S2S-${randomUUID().slice(0, 8).toUpperCase()}`,
    getStatus: async () => {
      throw Object.assign(new Error("missing"), { statusCode: "404" });
    },
    cancelTransaction: async (_c, orderId) => ({
      transaction_status: "cancel",
      order_id: orderId,
      gross_amount: "35000",
    }),
    chargeQris: async (_c, input) => pendingTx(input.orderId, input.amount),
    ...overrides,
  };
}

after(async () => {
  if (paymentIds.length) {
    await prisma.paymentEvent.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.paymentOrderAttempt.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
  }
  if (photoboxIds.length) await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("payment service reliability", () => {
  it("dedupes simultaneous creates with the same reference", async () => {
    const { device } = await fixture();
    let charges = 0;
    const port = mockPort({
      chargeQris: async (_c, input) => {
        charges += 1;
        await new Promise((r) => setTimeout(r, 30));
        return pendingTx(input.orderId, input.amount);
      },
    });
    const input = { reference: `ref-${randomUUID()}`, amount: 35000, description: "Std" };
    const [a, b] = await Promise.all([createPayment(device, input, port), createPayment(device, input, port)]);
    paymentIds.push(a.id);
    assert.equal(a.id, b.id);
    assert.equal(charges, 1);
    assert.ok(a.qrString);
    assert.equal(await prisma.paymentOrderAttempt.count({ where: { paymentId: a.id } }), 1);
  });

  it("does not start a second charge while the first is in flight without a QR", async () => {
    const { device } = await fixture();
    let releaseCharge!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseCharge = resolve;
    });
    let charges = 0;
    const orderIds: string[] = [];
    const port = mockPort({
      newOrderId: () => {
        const id = `S2S-LOCK-${randomUUID().slice(0, 8).toUpperCase()}`;
        orderIds.push(id);
        return id;
      },
      getStatus: async (_c, orderId) => pendingTx(orderId),
      chargeQris: async (_c, input) => {
        charges += 1;
        await gate;
        return pendingTx(input.orderId, input.amount);
      },
    });
    const input = { reference: `ref-${randomUUID()}`, amount: 35000 };
    const first = createPayment(device, input, port);
    for (let i = 0; i < 100 && charges < 1; i++) {
      await new Promise((r) => setTimeout(r, 10));
    }
    assert.equal(charges, 1, "first charge should be in flight before the second request");
    const second = await createPayment(device, input, port);
    releaseCharge();
    const done = await first;
    paymentIds.push(done.id);
    assert.equal(second.id, done.id);
    assert.equal(charges, 1);
    assert.equal(new Set(orderIds).size, 1);
    assert.equal(second.qrString, null);
  });

  it("rejects the same reference with a different amount", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const reference = `ref-${randomUUID()}`;
    const first = await createPayment(device, { reference, amount: 35000, description: "A" }, port);
    paymentIds.push(first.id);
    await assert.rejects(
      () => createPayment(device, { reference, amount: 40000, description: "A" }, port),
      (err: unknown) => err instanceof PaymentConflictError,
    );
  });

  it("keeps PAID when a stale pending status arrives concurrently", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const stale = { ...payment };
    await applyStatus(payment, paidTx(payment.orderId), "notification");
    const afterStale = await applyStatus(
      stale,
      { transaction_status: "pending", order_id: payment.orderId, gross_amount: "35000" },
      "status",
    );
    assert.equal(afterStale.status, "PAID");
    assert.ok(afterStale.paidAt);
  });

  it("webhook and polling reporting PAID concurrently settle once", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const [a, b] = await Promise.all([
      applyStatus(payment, paidTx(payment.orderId), "notification"),
      applyStatus(payment, paidTx(payment.orderId), "status"),
    ]);
    assert.equal(a.status, "PAID");
    assert.equal(b.status, "PAID");
    const row = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(row.status, "PAID");
    assert.ok(row.paidAt);
  });

  it("recognizes a late settlement for a previous order id", async () => {
    const { device } = await fixture();
    const oldOrder = `S2S-OLD-${randomUUID().slice(0, 8).toUpperCase()}`;
    const newOrder = `S2S-NEW-${randomUUID().slice(0, 8).toUpperCase()}`;
    let n = 0;
    const port = mockPort({
      newOrderId: () => (n++ === 0 ? oldOrder : newOrder),
      getStatus: async (_c, orderId) => {
        if (orderId === oldOrder) throw Object.assign(new Error("missing"), { statusCode: "404" });
        return pendingTx(orderId);
      },
      chargeQris: async (_c, input) => {
        if (input.orderId === oldOrder) {
          const err = new Error("timeout");
          err.name = "TimeoutError";
          throw err;
        }
        return pendingTx(input.orderId, input.amount);
      },
    });
    const reference = `ref-${randomUUID()}`;
    await assert.rejects(() => createPayment(device, { reference, amount: 35000 }, port));
    const row = await prisma.payment.findFirstOrThrow({ where: { photoboxId: device.id, clientReference: reference } });
    paymentIds.push(row.id);
    await prisma.payment.update({ where: { id: row.id }, data: { chargeLockUntil: new Date(Date.now() - 1_000) } });
    const retried = await createPayment(device, { reference, amount: 35000 }, port);
    assert.equal(retried.orderId, newOrder);
    const found = await findPaymentByOrderId(oldOrder);
    assert.ok(found);
    assert.equal(found.id, retried.id);
    const paid = await applyStatus(found, paidTx(oldOrder), "notification");
    assert.equal(paid.status, "PAID");
    assert.equal(await prisma.paymentOrderAttempt.count({ where: { paymentId: retried.id } }), 2);
  });

  it("duplicate webhook delivery remains idempotent", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const a = await applyStatus(payment, paidTx(payment.orderId), "notification");
    const b = await applyStatus(a, paidTx(payment.orderId), "notification");
    assert.equal(a.status, "PAID");
    assert.equal(b.status, "PAID");
    assert.equal(a.paidAt?.toISOString(), b.paidAt?.toISOString());
  });

  it("recovers after an abandoned in-flight charge once the lock expires", async () => {
    const { device } = await fixture();
    const firstOrder = `S2S-ABANDON-${randomUUID().slice(0, 8).toUpperCase()}`;
    const secondOrder = `S2S-RECOVER-${randomUUID().slice(0, 8).toUpperCase()}`;
    let n = 0;
    const port = mockPort({
      newOrderId: () => (n++ === 0 ? firstOrder : secondOrder),
      getStatus: async (_c, orderId) => {
        if (orderId === firstOrder) throw Object.assign(new Error("missing"), { statusCode: "404" });
        return pendingTx(orderId);
      },
      chargeQris: async (_c, input) => {
        if (input.orderId === firstOrder) {
          const err = new Error("process crashed");
          err.name = "AbortError";
          throw err;
        }
        return pendingTx(input.orderId, input.amount);
      },
    });
    const reference = `ref-${randomUUID()}`;
    await assert.rejects(() => createPayment(device, { reference, amount: 35000 }, port));
    const abandoned = await prisma.payment.findFirstOrThrow({
      where: { photoboxId: device.id, clientReference: reference },
    });
    paymentIds.push(abandoned.id);
    assert.equal(abandoned.orderId, firstOrder);
    assert.equal(abandoned.qrString, null);
    await prisma.payment.update({
      where: { id: abandoned.id },
      data: { chargeLockUntil: new Date(Date.now() - 1_000) },
    });
    const recovered = await createPayment(device, { reference, amount: 35000 }, port);
    assert.equal(recovered.id, abandoned.id);
    assert.equal(recovered.orderId, secondOrder);
    assert.ok(recovered.qrString);
  });

  it("leaves status unchanged when a state transition write fails", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);

    const original = prisma.$transaction.bind(prisma);
    let failedOnce = false;
    prisma.$transaction = (async (...args: Parameters<typeof prisma.$transaction>) => {
      if (!failedOnce) {
        failedOnce = true;
        throw new Error("simulated database failure");
      }
      return original(...args);
    }) as typeof prisma.$transaction;

    try {
      await assert.rejects(() => applyStatus(payment, paidTx(payment.orderId), "notification"));
      const row = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
      assert.equal(row.status, "PENDING");
      assert.equal(row.paidAt, null);
      const recovered = await applyStatus(payment, paidTx(payment.orderId), "notification");
      assert.equal(recovered.status, "PAID");
    } finally {
      prisma.$transaction = original;
    }
  });

  it("refresh uses the payment sandbox snapshot after tenant settings change to production", async () => {
    const { org, device, keyPlain } = await fixture("SANDBOX");
    const seen: Array<{ environment: string; serverKey: string }> = [];
    const port = mockPort({
      credentialsForPayment: (p) => {
        if (p.mode === "OWN" && !p.midtransServerKeyEnc) throw new PaymentNotConfiguredError("missing snapshot");
        const decrypted = credentialsForPayment(p);
        seen.push({ environment: decrypted.environment, serverKey: decrypted.serverKey });
        return decrypted;
      },
      getStatus: async (c, orderId) => {
        seen.push({ environment: c.environment, serverKey: c.serverKey });
        return paidTx(orderId);
      },
      chargeQris: async (c, input) => {
        seen.push({ environment: c.environment, serverKey: c.serverKey });
        return pendingTx(input.orderId, input.amount);
      },
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    assert.equal(payment.environment, "SANDBOX");
    assert.ok(payment.midtransServerKeyEnc);
    assert.equal(credentialsForPayment(payment).serverKey, keyPlain);
    await prisma.organization.update({
      where: { id: org.id },
      data: {
        midtransEnvironment: "PRODUCTION",
        midtransServerKeyEnc: encKey(`PROD-${randomUUID()}`),
        midtransServerKeyHint: "prod",
      },
    });
    const updated = await refreshFromMidtrans(payment, "status", payment.orderId, port);
    assert.equal(updated.status, "PAID");
    assert.ok(seen.every((s) => s.environment === "SANDBOX"));
    assert.ok(seen.some((s) => s.serverKey === keyPlain));
    assert.equal(paymentRequestFingerprint({ amount: 35000 }), paymentRequestFingerprint({ amount: 35000 }));
  });

  it("cancel and refresh keep production credentials after tenant settings change to sandbox", async () => {
    const { org, device, keyPlain } = await fixture("PRODUCTION");
    const seen: Array<{ environment: string; serverKey: string; op: string }> = [];
    const port = mockPort({
      credentialsForPayment: (p) => {
        const decrypted = credentialsForPayment(p);
        seen.push({ environment: decrypted.environment, serverKey: decrypted.serverKey, op: "creds" });
        return decrypted;
      },
      cancelTransaction: async (c, orderId) => {
        seen.push({ environment: c.environment, serverKey: c.serverKey, op: "cancel" });
        return { transaction_status: "cancel", order_id: orderId, gross_amount: "35000" };
      },
      getStatus: async (c, orderId) => {
        seen.push({ environment: c.environment, serverKey: c.serverKey, op: "status" });
        return { transaction_status: "cancel", order_id: orderId, gross_amount: "35000" };
      },
      chargeQris: async (c, input) => {
        seen.push({ environment: c.environment, serverKey: c.serverKey, op: "charge" });
        return pendingTx(input.orderId, input.amount);
      },
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    assert.equal(payment.environment, "PRODUCTION");
    await prisma.organization.update({
      where: { id: org.id },
      data: {
        midtransEnvironment: "SANDBOX",
        midtransServerKeyEnc: encKey(`SB-${randomUUID()}`),
        midtransServerKeyHint: "sb",
      },
    });
    const cancelled = await cancelPayment(payment, port);
    assert.equal(cancelled.status, "CANCELLED");
    assert.ok(seen.every((s) => s.environment === "PRODUCTION"));
    assert.ok(seen.some((s) => s.op === "cancel" && s.serverKey === keyPlain));

    // Webhook re-fetch path after cancel uses the same payment snapshot.
    const reFetched = await refreshFromMidtrans(cancelled, "notification", cancelled.orderId, port);
    assert.equal(reFetched.status, "CANCELLED");
    assert.ok(seen.filter((s) => s.op === "status").every((s) => s.environment === "PRODUCTION" && s.serverKey === keyPlain));
  });

  it("cancel falls back to refresh with payment credentials when Midtrans cancel errors", async () => {
    const { device, keyPlain } = await fixture("SANDBOX");
    const seen: string[] = [];
    const port = mockPort({
      credentialsForPayment: (p) => {
        const decrypted = credentialsForPayment(p);
        seen.push(decrypted.serverKey);
        return decrypted;
      },
      cancelTransaction: async () => {
        throw new MidtransError("already paid", "412", null);
      },
      getStatus: async (c, orderId) => {
        seen.push(c.serverKey);
        return paidTx(orderId);
      },
      chargeQris: async (_c, input) => pendingTx(input.orderId, input.amount),
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const updated = await cancelPayment(payment, port);
    assert.equal(updated.status, "PAID");
    assert.ok(seen.every((k) => k === keyPlain));
  });

  it("returns Midtrans QR URL and optional qr_string on successful charge", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000, description: "Std" }, port);
    paymentIds.push(payment.id);
    const view = toView(payment);
    assert.equal(view.status, "pending");
    assert.ok(view.qrCodeUrl?.startsWith("https://example.test/qr/"));
    assert.ok(view.qrCodeData?.startsWith("QR-"));
    assert.equal(view.clientReference, payment.clientReference);
    assert.equal(view.amount, 35000);
  });

  it("rejects a charge that has no QR action URL", async () => {
    const { device } = await fixture();
    const port = mockPort({
      chargeQris: async (_c, input) => ({
        transaction_status: "pending",
        order_id: input.orderId,
        gross_amount: String(input.amount),
        qr_string: "000201-should-not-be-enough-without-url",
      }),
    });
    await assert.rejects(
      () => createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port),
      (err: unknown) => err instanceof PaymentQrUnavailableError,
    );
  });

  it("rejects OWN mode with no stored Midtrans key", async () => {
    const { device } = await fixture();
    device.organization.midtransServerKeyEnc = null;
    const port = mockPort({
      credentialsFor: (o) => credentialsFor(o),
    });
    await assert.rejects(
      () => createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port),
      (err: unknown) => err instanceof PaymentNotConfiguredError,
    );
  });

  it("status poll stays on Cloud DB and does not regress PAID", async () => {
    const { device } = await fixture();
    const port = mockPort();
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    await applyStatus(payment, paidTx(payment.orderId), "notification");
    const polled = await currentStatus(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }), port);
    assert.equal(polled.status, "PAID");
    const view = toView(polled);
    assert.equal(view.status, "paid");
    assert.ok(view.paidAt);
  });

  it("does not return another photobox's payment", async () => {
    const a = await fixture();
    const b = await fixture();
    const port = mockPort();
    const payment = await createPayment(a.device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    assert.ok(await getDevicePayment(a.device.id, payment.id));
    assert.equal(await getDevicePayment(b.device.id, payment.id), null);
  });

  it("rejects an invalid webhook signature and accepts a valid duplicate without regressing PAID", async () => {
    const { device, keyPlain, sigPlain } = await fixture();
    const port = mockPort({
      credentialsForPayment: (p) => credentialsForPayment(p),
      getStatus: async (_c, orderId) => paidTx(orderId),
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const invalid = await handleMidtransNotification({
      order_id: payment.orderId,
      status_code: "200",
      gross_amount: "35000.00",
      signature_key: "ab".repeat(64),
    });
    assert.equal(invalid.http, 200);
    if (invalid.http === 200 && "ignored" in invalid.body) assert.equal(invalid.body.ignored, true);
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status, "PENDING");

    const signedWithServerKey = await handleMidtransNotification({
      order_id: payment.orderId,
      status_code: "200",
      gross_amount: "35000.00",
      signature_key: midtransNotificationSignature(payment.orderId, "200", "35000.00", keyPlain),
    });
    assert.equal(signedWithServerKey.http, 200);
    if (signedWithServerKey.http === 200 && "ignored" in signedWithServerKey.body) {
      assert.equal(signedWithServerKey.body.ignored, true);
    }
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status, "PENDING");

    const signature_key = midtransNotificationSignature(payment.orderId, "200", "35000.00", sigPlain);
    const body = {
      order_id: payment.orderId,
      status_code: "200",
      gross_amount: "35000.00",
      signature_key,
    };
    const first = await handleMidtransNotification(body, port);
    const second = await handleMidtransNotification(body, port);
    assert.equal(first.http, 200);
    assert.equal(second.http, 200);
    if (first.http === 200 && "status" in first.body) assert.equal(first.body.status, "PAID");
    if (second.http === 200 && "status" in second.body) assert.equal(second.body.status, "PAID");
    const row = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(row.status, "PAID");
  });

  it("ignores unknown order ids and accepts a historical order id", async () => {
    const { device, sigPlain } = await fixture();
    const oldOrder = `S2S-OLD-${randomUUID().slice(0, 8).toUpperCase()}`;
    const newOrder = `S2S-NEW-${randomUUID().slice(0, 8).toUpperCase()}`;
    let n = 0;
    const port = mockPort({
      newOrderId: () => (n++ === 0 ? oldOrder : newOrder),
      getStatus: async (_c, orderId) => {
        if (orderId === oldOrder) throw Object.assign(new Error("missing"), { statusCode: "404" });
        return pendingTx(orderId);
      },
      chargeQris: async (_c, input) => {
        if (input.orderId === oldOrder) {
          const err = new Error("timeout");
          err.name = "TimeoutError";
          throw err;
        }
        return pendingTx(input.orderId, input.amount);
      },
    });
    const reference = `ref-${randomUUID()}`;
    await assert.rejects(() => createPayment(device, { reference, amount: 35000 }, port));
    const row = await prisma.payment.findFirstOrThrow({ where: { photoboxId: device.id, clientReference: reference } });
    paymentIds.push(row.id);
    await prisma.payment.update({ where: { id: row.id }, data: { chargeLockUntil: new Date(Date.now() - 1_000) } });
    const retried = await createPayment(device, { reference, amount: 35000 }, port);
    const unknown = await handleMidtransNotification({
      order_id: "S2S-NO-SUCH-ORDER",
      status_code: "200",
      gross_amount: "35000.00",
      signature_key: midtransNotificationSignature("S2S-NO-SUCH-ORDER", "200", "35000.00", sigPlain),
    });
    assert.equal(unknown.http, 200);
    if (unknown.http === 200 && "ignored" in unknown.body) assert.equal(unknown.body.ignored, true);

    const paidPort = mockPort({
      credentialsForPayment: (p) => credentialsForPayment(p),
      getStatus: async (_c, orderId) => paidTx(orderId),
    });
    const historical = await handleMidtransNotification(
      {
        order_id: oldOrder,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(oldOrder, "200", "35000.00", sigPlain),
      },
      paidPort,
    );
    assert.equal(historical.http, 200);
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: retried.id } })).status, "PAID");
  });

  it("returns 502 when Midtrans status fetch fails after a valid signature", async () => {
    const { device, sigPlain } = await fixture();
    const port = mockPort({
      credentialsForPayment: (p) => credentialsForPayment(p),
      getStatus: async () => {
        throw new MidtransError("upstream", "500", { status_message: "unavailable" });
      },
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    const result = await handleMidtransNotification(
      {
        order_id: payment.orderId,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(payment.orderId, "200", "35000.00", sigPlain),
      },
      port,
    );
    assert.equal(result.http, 502);
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } })).status, "PENDING");
  });

  it("blocks new OWN charges when Signature Secret is missing", async () => {
    const { device } = await fixture();
    device.organization.midtransSignatureSecretEnc = null;
    const port = mockPort({
      credentialsFor: (o) => credentialsFor(o),
    });
    await assert.rejects(
      () => createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port),
      (err: unknown) => err instanceof PaymentNotConfiguredError,
    );
  });

  it("accepts OWN snapshot, current, and unexpired previous secrets, then rejects previous after expiry", async () => {
    const { org, device, sigPlain } = await fixture();
    const port = mockPort({
      credentialsForPayment: (p) => credentialsForPayment(p),
      getStatus: async (_c, orderId) => paidTx(orderId),
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);

    const rotated = `sig-rotated-${randomUUID()}`;
    await prisma.organization.update({
      where: { id: org.id },
      data: {
        midtransSignatureSecretEnc: encKey(rotated),
        midtransSignatureSecretHint: rotated.slice(-4),
        midtransPrevSignatureSecretEnc: encKey(sigPlain),
        midtransPrevSignatureSecretExpiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    device.organization = await prisma.organization.findUniqueOrThrow({ where: { id: org.id } });

    const snapshotBody = {
      order_id: payment.orderId,
      status_code: "200",
      gross_amount: "35000.00",
      signature_key: midtransNotificationSignature(payment.orderId, "200", "35000.00", sigPlain),
    };
    const snapshot = await handleMidtransNotification(snapshotBody, port);
    assert.equal(snapshot.http, 200);
    if (snapshot.http === 200 && "status" in snapshot.body) assert.equal(snapshot.body.status, "PAID");

    const currentPayment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, mockPort());
    paymentIds.push(currentPayment.id);
    const currentOk = await handleMidtransNotification(
      {
        order_id: currentPayment.orderId,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(currentPayment.orderId, "200", "35000.00", rotated),
      },
      port,
    );
    assert.equal(currentOk.http, 200);

    const previousPayment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, mockPort());
    paymentIds.push(previousPayment.id);
    const previousOk = await handleMidtransNotification(
      {
        order_id: previousPayment.orderId,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(previousPayment.orderId, "200", "35000.00", sigPlain),
      },
      port,
    );
    assert.equal(previousOk.http, 200);
    if (previousOk.http === 200 && "status" in previousOk.body) assert.equal(previousOk.body.status, "PAID");

    await prisma.organization.update({
      where: { id: org.id },
      data: { midtransPrevSignatureSecretExpiresAt: new Date(Date.now() - 1000) },
    });
    device.organization = await prisma.organization.findUniqueOrThrow({ where: { id: org.id } });
    const expiredPayment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, mockPort());
    paymentIds.push(expiredPayment.id);
    const expired = await handleMidtransNotification(
      {
        order_id: expiredPayment.orderId,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(expiredPayment.orderId, "200", "35000.00", sigPlain),
      },
      port,
    );
    assert.equal(expired.http, 200);
    if (expired.http === 200 && "ignored" in expired.body) assert.equal(expired.body.ignored, true);
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: expiredPayment.id } })).status, "PENDING");
  });

  it("accepts a legacy OWN payment signed with the historical Server Key", async () => {
    const { device, keyPlain } = await fixture();
    const port = mockPort({
      credentialsForPayment: (p) => credentialsForPayment(p),
      getStatus: async (_c, orderId) => paidTx(orderId),
    });
    const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
    paymentIds.push(payment.id);
    await prisma.payment.update({
      where: { id: payment.id },
      data: { midtransSignatureSecretEnc: null, midtransLegacyServerKeyHmac: true },
    });
    await prisma.organization.update({
      where: { id: device.organizationId },
      data: { midtransSignatureSecretEnc: null, midtransSignatureSecretHint: null },
    });
    const legacy = await handleMidtransNotification(
      {
        order_id: payment.orderId,
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature(payment.orderId, "200", "35000.00", keyPlain),
      },
      port,
    );
    assert.equal(legacy.http, 200);
    if (legacy.http === 200 && "status" in legacy.body) assert.equal(legacy.body.status, "PAID");
  });

  it("uses CENTRAL current and previous Signature Secrets and blocks new CENTRAL charges without the secret", async () => {
    const prev = {
      server: process.env["MIDTRANS_SERVER_KEY"],
      current: process.env["MIDTRANS_SIGNATURE_SECRET_KEY"],
      previous: process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"],
      expires: process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"],
      environment: process.env["MIDTRANS_ENVIRONMENT"],
    };
    process.env["MIDTRANS_SERVER_KEY"] = "SB-Mid-server-central-test";
    process.env["MIDTRANS_ENVIRONMENT"] = "sandbox";
    delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY"];
    try {
      const org = await prisma.organization.create({
        data: {
          name: `Central Pay ${randomUUID()}`,
          slug: `central-${randomUUID().slice(0, 8)}`,
          paymentMode: "CENTRAL",
          midtransEnvironment: "SANDBOX",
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
      const device = { ...box, organization: org };
      await assert.rejects(
        () =>
          createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, mockPort({ credentialsFor: (o) => credentialsFor(o) })),
        (err: unknown) => err instanceof PaymentNotConfiguredError,
      );

      process.env["MIDTRANS_SIGNATURE_SECRET_KEY"] = "central-current-secret";
      process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"] = "central-previous-secret";
      process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"] = new Date(Date.now() + 60_000).toISOString();
      const port = mockPort({
        credentialsFor: (o) => credentialsFor(o),
        credentialsForPayment: (p) => credentialsForPayment(p),
        getStatus: async (_c, orderId) => paidTx(orderId),
      });
      const payment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
      paymentIds.push(payment.id);
      assert.equal(payment.midtransLegacyServerKeyHmac, false);

      const current = await handleMidtransNotification(
        {
          order_id: payment.orderId,
          status_code: "200",
          gross_amount: "35000.00",
          signature_key: midtransNotificationSignature(payment.orderId, "200", "35000.00", "central-current-secret"),
        },
        port,
      );
      assert.equal(current.http, 200);

      const previousPayment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
      paymentIds.push(previousPayment.id);
      const previous = await handleMidtransNotification(
        {
          order_id: previousPayment.orderId,
          status_code: "200",
          gross_amount: "35000.00",
          signature_key: midtransNotificationSignature(previousPayment.orderId, "200", "35000.00", "central-previous-secret"),
        },
        port,
      );
      assert.equal(previous.http, 200);

      process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"] = new Date(Date.now() - 1000).toISOString();
      const expiredPayment = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, port);
      paymentIds.push(expiredPayment.id);
      const expired = await handleMidtransNotification(
        {
          order_id: expiredPayment.orderId,
          status_code: "200",
          gross_amount: "35000.00",
          signature_key: midtransNotificationSignature(expiredPayment.orderId, "200", "35000.00", "central-previous-secret"),
        },
        port,
      );
      assert.equal(expired.http, 200);
      if (expired.http === 200 && "ignored" in expired.body) assert.equal(expired.body.ignored, true);
      assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: expiredPayment.id } })).status, "PENDING");
    } finally {
      if (prev.server === undefined) delete process.env["MIDTRANS_SERVER_KEY"];
      else process.env["MIDTRANS_SERVER_KEY"] = prev.server;
      if (prev.current === undefined) delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY"];
      else process.env["MIDTRANS_SIGNATURE_SECRET_KEY"] = prev.current;
      if (prev.previous === undefined) delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"];
      else process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"] = prev.previous;
      if (prev.expires === undefined) delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"];
      else process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"] = prev.expires;
      if (prev.environment === undefined) delete process.env["MIDTRANS_ENVIRONMENT"];
      else process.env["MIDTRANS_ENVIRONMENT"] = prev.environment;
    }
  });

  it("records a 403 charge with the provider body and does not retry", async () => {
    const { device } = await fixture();
    let charges = 0;
    const port = mockPort({
      chargeQris: async (_c, input) => {
        charges += 1;
        throw new MidtransError("Access denied", "403", { error: "Access denied" }, {
          httpStatus: 403,
          endpoint: "https://api.sandbox.midtrans.com/v2/charge",
          environment: "SANDBOX",
          orderId: input.orderId,
          contentType: "application/json",
          correlationId: "corr-int-403",
          requestHeaders: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: "Basic [redacted]",
          },
        });
      },
    });
    const reference = `ref-${randomUUID()}`;
    await assert.rejects(
      () => createPayment(device, { reference, amount: 35000 }, port),
      (err: unknown) => err instanceof MidtransError && err.message === "Access denied" && err.context?.httpStatus === 403,
    );
    const row = await prisma.payment.findFirstOrThrow({
      where: { photoboxId: device.id, clientReference: reference },
    });
    paymentIds.push(row.id);
    assert.equal(row.status, "FAILED");
    assert.equal(row.environment, "SANDBOX");
    assert.equal(row.mode, "OWN");
    const attempt = await prisma.paymentOrderAttempt.findFirstOrThrow({ where: { paymentId: row.id } });
    assert.equal(attempt.httpStatus, 403);
    assert.equal(attempt.retryable, false);
    assert.equal(attempt.outcome, "failed");
    assert.equal(attempt.errorMessage, "Access denied");
    assert.equal(attempt.correlationId, "corr-int-403");
    const dumped = JSON.stringify(attempt.providerResponse);
    assert.ok(dumped.includes("Access denied"));
    assert.equal(dumped.includes("SB-Mid-server"), false);
    const event = await prisma.paymentEvent.findFirstOrThrow({
      where: { paymentId: row.id, source: "charge_failed" },
    });
    assert.equal(JSON.stringify(event.raw).includes("Access denied"), true);
    await assert.rejects(() => createPayment(device, { reference, amount: 35000 }, port));
    assert.equal(charges, 1);
  });

  it("keeps a successful attempt when another reference fails", async () => {
    const { device } = await fixture();
    const ok = await createPayment(device, { reference: `ref-${randomUUID()}`, amount: 35000 }, mockPort());
    paymentIds.push(ok.id);
    const okAttempt = await prisma.paymentOrderAttempt.findFirstOrThrow({ where: { paymentId: ok.id } });
    assert.equal(okAttempt.outcome, "charged");
    const port = mockPort({
      chargeQris: async (_c, input) => {
        throw new MidtransError("Access denied", "403", { error: "Access denied" }, {
          httpStatus: 403,
          endpoint: "https://api.sandbox.midtrans.com/v2/charge",
          environment: "SANDBOX",
          orderId: input.orderId,
          contentType: "application/json",
          correlationId: "corr-other",
          requestHeaders: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: "Basic [redacted]",
          },
        });
      },
    });
    const badRef = `ref-${randomUUID()}`;
    await assert.rejects(() => createPayment(device, { reference: badRef, amount: 35000 }, port));
    const bad = await prisma.payment.findFirstOrThrow({
      where: { photoboxId: device.id, clientReference: badRef },
    });
    paymentIds.push(bad.id);
    const stillOk = await prisma.paymentOrderAttempt.findFirstOrThrow({ where: { paymentId: ok.id } });
    assert.equal(stillOk.outcome, "charged");
    assert.equal((await prisma.payment.findUniqueOrThrow({ where: { id: ok.id } })).status, "PENDING");
    assert.ok(ok.qrImageUrl);
  });

  it("still surfaces the Midtrans error when attempt logging fails", async () => {
    const { device } = await fixture();
    const originalCreate = prisma.paymentEvent.create.bind(prisma.paymentEvent);
    prisma.paymentEvent.create = (async () => {
      throw new Error("event write failed");
    }) as unknown as typeof prisma.paymentEvent.create;
    const port = mockPort({
      chargeQris: async (_c, input) => {
        throw new MidtransError("Access denied", "403", { error: "Access denied" }, {
          httpStatus: 403,
          endpoint: "https://api.sandbox.midtrans.com/v2/charge",
          environment: "SANDBOX",
          orderId: input.orderId,
          contentType: "application/json",
          correlationId: "corr-log-fail",
          requestHeaders: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: "Basic [redacted]",
          },
        });
      },
    });
    const reference = `ref-${randomUUID()}`;
    try {
      await assert.rejects(
        () => createPayment(device, { reference, amount: 35000 }, port),
        (err: unknown) => err instanceof MidtransError && err.message === "Access denied",
      );
    } finally {
      prisma.paymentEvent.create = originalCreate;
    }
    const row = await prisma.payment.findFirst({ where: { photoboxId: device.id, clientReference: reference } });
    if (row) paymentIds.push(row.id);
  });
});

describe("classifyPhotoboxForPayments", () => {
  it("maps missing token and unbound license", () => {
    assert.equal(classifyPhotoboxForPayments(null), "unauthorized");
    assert.equal(classifyPhotoboxForPayments({ license: null }), "unbound");
    assert.equal(classifyPhotoboxForPayments({ license: { id: "lic" } }), "ok");
  });
});

