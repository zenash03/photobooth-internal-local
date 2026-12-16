import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Payment } from "@snap2snap/database";
import {
  classifyChargeFailure,
  decideApplyStatus,
  isChargeRetryable,
  isProviderNotFound,
  isProviderTimeout,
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
    sessionId: null,
    description: null,
    frameName: null,
    amount: 35000,
    mode: "OWN",
    environment: "SANDBOX",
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
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  } as Payment;
}

describe("shouldReturnExistingPayment", () => {
  it("returns pending payments that already have a QR (successful duplicate)", () => {
    assert.equal(shouldReturnExistingPayment(payment({ status: "PENDING", qrString: "000201" })), true);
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

describe("isChargeRetryable", () => {
  it("allows failed charge followed by retry", () => {
    assert.equal(isChargeRetryable(payment({ status: "FAILED" })), true);
  });
  it("allows unfinished pending (provider timeout / crash before QR)", () => {
    assert.equal(isChargeRetryable(payment({ status: "PENDING", qrString: null })), true);
  });
  it("rejects pending with QR", () => {
    assert.equal(isChargeRetryable(payment({ status: "PENDING", qrString: "000201" })), false);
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
    assert.equal(classifyChargeFailure(new MidtransError("nope", "400", {})), "rejected");
  });
  it("detects Midtrans not-found", () => {
    assert.equal(isProviderNotFound(new MidtransError("missing", "404", {})), true);
    assert.equal(isProviderNotFound(new MidtransError("bad", "500", {})), false);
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
