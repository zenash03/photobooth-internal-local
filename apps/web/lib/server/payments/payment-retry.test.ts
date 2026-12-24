import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Payment } from "@memori-abadi/database";
import {
  chargeFailureRetryable,
  chargeLockUntil,
  classifyChargeFailure,
  decideApplyStatus,
  isChargeInFlight,
  isChargeRetryable,
  isProviderNotFound,
  isProviderTimeout,
  paymentRequestFingerprint,
  providerBlocksNewCharge,
  shouldReturnExistingPayment,
} from "./payment-retry";

class MidtransError extends Error {
  constructor(
    message: string,
    readonly statusCode: string | null,
    readonly body: unknown,
  ) {
    super(message);
  }
}

function payment(partial: Partial<Payment>): Payment {
  return {
    id: "p1",
    organizationId: "o1",
    photoboxId: "b1",
    orderId: "S2S-ORDER",
    clientReference: "ref-12345678",
    requestFingerprint: "fp",
    sessionId: null,
    description: null,
    frameName: null,
    amount: 35000,
    mode: "OWN",
    environment: "SANDBOX",
    midtransServerKeyEnc: null,
    midtransSignatureSecretEnc: null,
    midtransLegacyServerKeyHmac: false,
    status: "PENDING",
    paymentType: "qris",
    acquirer: null,
    issuer: null,
    midtransTransactionId: null,
    qrString: null,
    qrImageUrl: null,
    expiresAt: null,
    paidAt: null,
    lastCheckedAt: null,
    chargeLockUntil: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  } as Payment;
}

describe("shouldReturnExistingPayment", () => {
  it("returns pending payments that already have a QR (successful duplicate)", () => {
    assert.equal(shouldReturnExistingPayment(payment({ status: "PENDING", qrString: "000201" })), true);
    assert.equal(shouldReturnExistingPayment(payment({ status: "PENDING", qrImageUrl: "https://api.sandbox.midtrans.com/v2/qris/x/qr-code" })), true);
  });
  it("returns settled and terminal outcomes", () => {
    assert.equal(shouldReturnExistingPayment(payment({ status: "PAID", qrString: "000201" })), true);
    assert.equal(shouldReturnExistingPayment(payment({ status: "EXPIRED" })), true);
    assert.equal(shouldReturnExistingPayment(payment({ status: "CANCELLED" })), true);
    assert.equal(shouldReturnExistingPayment(payment({ status: "REFUNDED" })), true);
  });
  it("does not return failed or unfinished pending", () => {
    assert.equal(shouldReturnExistingPayment(payment({ status: "FAILED" })), false);
    assert.equal(shouldReturnExistingPayment(payment({ status: "PENDING", qrString: null })), false);
  });
});

describe("isChargeInFlight / isChargeRetryable", () => {
  const now = new Date("2026-06-16T12:00:00.000Z");

  it("treats a live charge lock without QR as in-flight, not retryable", () => {
    const row = payment({ status: "PENDING", qrString: null, chargeLockUntil: chargeLockUntil(now) });
    assert.equal(isChargeInFlight(row, now), true);
    assert.equal(isChargeRetryable(row, now), false);
  });

  it("allows retry after the lock expires with no QR", () => {
    const row = payment({
      status: "PENDING",
      qrString: null,
      chargeLockUntil: new Date(now.getTime() - 1_000),
    });
    assert.equal(isChargeInFlight(row, now), false);
    assert.equal(isChargeRetryable(row, now), true);
  });

  it("allows failed charge followed by retry", () => {
    assert.equal(isChargeRetryable(payment({ status: "FAILED" }), now), true);
  });

  it("does not retry a permission/authorization failure", () => {
    assert.equal(isChargeRetryable(payment({ status: "FAILED" }), now, false), false);
  });

  it("rejects pending with QR", () => {
    assert.equal(isChargeRetryable(payment({ status: "PENDING", qrString: "000201" }), now), false);
    assert.equal(
      isChargeRetryable(payment({ status: "PENDING", qrImageUrl: "https://api.sandbox.midtrans.com/v2/qris/x/qr-code" }), now),
      false,
    );
  });
});

describe("providerBlocksNewCharge", () => {
  it("blocks when Midtrans already has pending or paid", () => {
    assert.equal(providerBlocksNewCharge({ transaction_status: "pending" }), true);
    assert.equal(providerBlocksNewCharge({ transaction_status: "settlement" }), true);
  });
  it("allows a new charge after failure/expire/cancel", () => {
    assert.equal(providerBlocksNewCharge({ transaction_status: "failure" }), false);
    assert.equal(providerBlocksNewCharge({ transaction_status: "expire" }), false);
    assert.equal(providerBlocksNewCharge({ transaction_status: "cancel" }), false);
  });
});

describe("classifyChargeFailure / provider probes", () => {
  it("treats timeouts as uncertain (not permanent failure)", () => {
    const timeout = new Error("aborted");
    timeout.name = "TimeoutError";
    assert.equal(classifyChargeFailure(timeout), "timeout");
    assert.equal(isProviderTimeout(timeout), true);
  });
  it("treats Midtrans rejections as rejected", () => {
    assert.equal(classifyChargeFailure(new MidtransError("nope", "400", {})), "validation");
    assert.equal(chargeFailureRetryable("validation"), false);
  });
  it("treats 403 authorization as non-retryable permission failure", () => {
    const err = new MidtransError("Access denied", "403", { error: "Access denied" });
    (err as { context?: { httpStatus: number } }).context = { httpStatus: 403 };
    assert.equal(classifyChargeFailure(err), "permission");
    assert.equal(chargeFailureRetryable("permission"), false);
  });
  it("treats 5xx as temporary and retryable", () => {
    const err = new MidtransError("unavailable", "503", {});
    (err as { context?: { httpStatus: number } }).context = { httpStatus: 503 };
    assert.equal(classifyChargeFailure(err), "temporary");
    assert.equal(chargeFailureRetryable("temporary"), true);
  });
  it("detects Midtrans not-found", () => {
    assert.equal(isProviderNotFound(new MidtransError("missing", "404", {})), true);
    assert.equal(isProviderNotFound(new MidtransError("bad", "500", {})), false);
  });
});

describe("paymentRequestFingerprint", () => {
  it("is stable for the same immutable fields", () => {
    const a = paymentRequestFingerprint({ amount: 35000, description: "Std", sessionId: "s1", frameName: "classic" });
    const b = paymentRequestFingerprint({ amount: 35000, description: "Std", sessionId: "s1", frameName: "classic" });
    assert.equal(a, b);
  });
  it("changes when amount or other immutable fields change", () => {
    const base = paymentRequestFingerprint({ amount: 35000, description: "Std" });
    assert.notEqual(base, paymentRequestFingerprint({ amount: 40000, description: "Std" }));
    assert.notEqual(base, paymentRequestFingerprint({ amount: 35000, description: "Other" }));
    assert.notEqual(base, paymentRequestFingerprint({ amount: 35000, description: "Std", frameName: "x" }));
  });
});

describe("decideApplyStatus (duplicate webhook)", () => {
  it("records probes but does not regress status", () => {
    const first = decideApplyStatus("PENDING", { transaction_status: "settlement" });
    assert.equal(first.next, "PAID");
    assert.equal(first.recordEvent, true);
    const dup = decideApplyStatus("PAID", { transaction_status: "settlement" });
    assert.equal(dup.next, "PAID");
    assert.equal(dup.recordEvent, true);
    const latePending = decideApplyStatus("PAID", { transaction_status: "pending" });
    assert.equal(latePending.next, "PAID");
  });
});
