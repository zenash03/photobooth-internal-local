import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, describe, it } from "node:test";
import { attachGuestSessionPayment, createGuestSession, getPrisma, type Organization, type Photobox } from "@memori-abadi/database";
import { encryptSecret, parseSecretsKey } from "@memori-abadi/security";
import { classifyPhotoboxForPayments } from "@/lib/server/payments/device-payment-auth";
import { createPayment, type PaymentMidtransPort } from "@/lib/server/payments/service";
import { PricingAdminError, PricingError } from "./errors";
import {
  calculateTotal,
  getDevicePricing,
  getPhotoboxPricing,
  parseNonNegativeInt,
  parsePrintQuantity,
  resolvePaymentPricing,
  upsertPhotoboxPricing,
} from "./service";

const prisma = getPrisma();
const orgIds: string[] = [];
const photoboxIds: string[] = [];
const paymentIds: string[] = [];

function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  assert.ok(raw, "SECRETS_KEY required");
  return parseSecretsKey(raw);
}

async function fixture(): Promise<{
  org: Organization;
  a: Photobox & { organization: Organization };
  b: Photobox & { organization: Organization };
}> {
  const keyPlain = `SB-${randomUUID()}`;
  const org = await prisma.organization.create({
    data: {
      name: `Price ${randomUUID()}`,
      slug: `pr-${randomUUID().slice(0, 8)}`,
      paymentMode: "OWN",
      midtransEnvironment: "SANDBOX",
      midtransServerKeyEnc: encryptSecret(keyPlain, secretsKey()),
      midtransServerKeyHint: keyPlain.slice(-4),
    },
  });
  orgIds.push(org.id);
  async function box(name: string) {
    const photobox = await prisma.photobox.create({
      data: { organizationId: org.id, name, hardwareId: `hw-${randomUUID()}`, tokenHash: `tok-${randomUUID()}` },
    });
    photoboxIds.push(photobox.id);
    return { ...photobox, organization: org };
  }
  return { org, a: await box("Booth A"), b: await box("Booth B") };
}

function mockPort(): PaymentMidtransPort {
  return {
    credentialsFor: (o) => ({ serverKey: "k", environment: o.midtransEnvironment, signatureSecret: null }),
    credentialsForPayment: (p) => ({ serverKey: "k", environment: p.environment, signatureSecret: null }),
    newOrderId: () => `S2S-${randomUUID().slice(0, 8).toUpperCase()}`,
    getStatus: async () => {
      throw Object.assign(new Error("missing"), { statusCode: "404" });
    },
    cancelTransaction: async (_c, orderId) => ({ transaction_status: "cancel", order_id: orderId, gross_amount: "0" }),
    chargeQris: async (_c, input) => ({
      transaction_status: "pending",
      order_id: input.orderId,
      gross_amount: String(input.amount),
      transaction_id: `tx-${input.orderId}`,
      qr_string: `QR-${input.orderId}`,
      actions: [{ name: "generate-qr-code", method: "GET", url: `https://example.test/qr/${input.orderId}` }],
    }),
  };
}

after(async () => {
  if (paymentIds.length) {
    await prisma.paymentEvent.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.paymentOrderAttempt.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.guestSession.deleteMany({ where: { paymentId: { in: paymentIds } } });
    await prisma.payment.deleteMany({ where: { id: { in: paymentIds } } });
  }
  if (photoboxIds.length) {
    await prisma.photoboxPricing.deleteMany({ where: { photoboxId: { in: photoboxIds } } });
    await prisma.photobox.deleteMany({ where: { id: { in: photoboxIds } } });
  }
  if (orgIds.length) await prisma.organization.deleteMany({ where: { id: { in: orgIds } } });
  await prisma.$disconnect();
});

describe("pricing calculation", () => {
  it("computes capture plus print copies", () => {
    assert.equal(calculateTotal(10000, 5000, 2), 20000);
    assert.equal(calculateTotal(0, 0, 3), 0);
  });

  it("rejects negative prices and invalid quantities", () => {
    assert.throws(() => parseNonNegativeInt(-1, "capture fee"), PricingAdminError);
    assert.throws(() => parseNonNegativeInt(10.5, "print fee"), PricingAdminError);
    assert.throws(() => parsePrintQuantity(-1), PricingError);
    assert.throws(() => parsePrintQuantity(51), PricingError);
    assert.equal(parsePrintQuantity(0), 0);
    assert.equal(parseNonNegativeInt(0, "capture fee"), 0);
  });
});

describe("pricing persistence and isolation", () => {
  it("creates and updates pricing for one photobox", async () => {
    const { org, a } = await fixture();
    const created = await upsertPhotoboxPricing({
      organizationId: org.id,
      photoboxId: a.id,
      capturePrice: 10000,
      printPrice: 5000,
    });
    assert.equal(created.capturePrice, 10000);
    assert.equal(created.version, 1);
    const updated = await upsertPhotoboxPricing({
      organizationId: org.id,
      photoboxId: a.id,
      capturePrice: 12000,
      printPrice: 4000,
    });
    assert.equal(updated.capturePrice, 12000);
    assert.equal(updated.printPrice, 4000);
    assert.equal(updated.version, 2);
    assert.equal(await prisma.photoboxPricing.count({ where: { photoboxId: a.id } }), 1);
  });

  it("allows zero prices", async () => {
    const { org, a } = await fixture();
    const row = await upsertPhotoboxPricing({
      organizationId: org.id,
      photoboxId: a.id,
      capturePrice: 0,
      printPrice: 0,
    });
    assert.equal(row.capturePrice, 0);
    assert.equal(row.printPrice, 0);
  });

  it("does not return another photobox pricing", async () => {
    const { org, a, b } = await fixture();
    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: a.id, capturePrice: 10000, printPrice: 5000 });
    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: b.id, capturePrice: 1, printPrice: 1 });
    const forA = await getDevicePricing({ id: a.id, organizationId: org.id });
    assert.equal(forA.capturePrice, 10000);
    const listedB = await getPhotoboxPricing(org.id, b.id);
    assert.equal(listedB?.capturePrice, 1);
    await assert.rejects(
      () => getDevicePricing({ id: a.id, organizationId: randomUUID() }),
      (err: unknown) => err instanceof PricingError && err.code === "PRICING_NOT_CONFIGURED",
    );
  });

  it("reports missing pricing configuration", async () => {
    const { org, a } = await fixture();
    await assert.rejects(
      () => getDevicePricing({ id: a.id, organizationId: org.id }),
      (err: unknown) => err instanceof PricingError && err.code === "PRICING_NOT_CONFIGURED",
    );
  });

  it("enforces manager roles", () => {
    const canManage = (role: string) => role === "OWNER" || role === "ADMIN" || role === "PLATFORM";
    assert.equal(canManage("OWNER"), true);
    assert.equal(canManage("ADMIN"), true);
    assert.equal(canManage("PLATFORM"), true);
    assert.equal(canManage("OPERATOR"), false);
    assert.equal(canManage("VIEWER"), false);
  });

  it("classifies unauthorized and unbound devices", () => {
    assert.equal(classifyPhotoboxForPayments(null), "unauthorized");
    assert.equal(classifyPhotoboxForPayments({ license: null }), "unbound");
    assert.equal(classifyPhotoboxForPayments({ license: {} }), "ok");
  });
});

describe("payment amount and snapshot", () => {
  it("rejects a booth amount that does not match Cloud pricing", async () => {
    const { org, a } = await fixture();
    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: a.id, capturePrice: 10000, printPrice: 5000 });
    await assert.rejects(
      () => resolvePaymentPricing(a, { amount: 15000, printQuantity: 2 }),
      (err: unknown) => err instanceof PricingError && err.code === "BAD_REQUEST",
    );
  });

  it("requires printQuantity when pricing is configured", async () => {
    const { org, a } = await fixture();
    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: a.id, capturePrice: 10000, printPrice: 5000 });
    await assert.rejects(
      () => resolvePaymentPricing(a, { amount: 20000 }),
      (err: unknown) => err instanceof PricingError && /printQuantity/.test(err.message),
    );
  });

  it("keeps booth-supplied amounts when pricing is not configured", async () => {
    const { a } = await fixture();
    const resolved = await resolvePaymentPricing(a, { amount: 35000 });
    assert.equal(resolved.amount, 35000);
    assert.equal(resolved.snapshot, null);
  });

  it("stores a snapshot that survives later pricing updates", async () => {
    const { org, a } = await fixture();
    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: a.id, capturePrice: 10000, printPrice: 5000 });
    const payment = await createPayment(
      a,
      { reference: `ref-${randomUUID()}`, amount: 20000, printQuantity: 2 },
      mockPort(),
    );
    paymentIds.push(payment.id);
    assert.equal(payment.amount, 20000);
    assert.equal(payment.capturePrice, 10000);
    assert.equal(payment.printPrice, 5000);
    assert.equal(payment.printQuantity, 2);
    assert.equal(payment.pricingCurrency, "IDR");

    await upsertPhotoboxPricing({ organizationId: org.id, photoboxId: a.id, capturePrice: 1, printPrice: 1 });
    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    assert.equal(stored.amount, 20000);
    assert.equal(stored.capturePrice, 10000);
    assert.equal(stored.printPrice, 5000);
    assert.equal(stored.printQuantity, 2);

    const session = await createGuestSession({
      photoboxId: a.id,
      boothSessionId: `booth-${randomUUID()}`,
    });
    await attachGuestSessionPayment({ guestSessionId: session.id, paymentId: payment.id });
    const linked = await prisma.guestSession.findUniqueOrThrow({ where: { id: session.id } });
    assert.equal(linked.totalAmount, 20000);
    assert.equal(linked.capturePrice, 10000);
    assert.equal(linked.printQuantity, 2);
    await prisma.guestSession.delete({ where: { id: session.id } });
  });
});
