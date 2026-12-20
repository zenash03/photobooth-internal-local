import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createPaymentRequestSchema } from "@memori-abadi/contracts";
import {
  describeMidtransFailure,
  MidtransError,
  midtransBasicAuthValue,
  midtransKeyClass,
  midtransKeyFingerprint,
  midtransNotificationSignature,
  normalizeMidtransServerKey,
  notificationSignatureMatches,
  PaymentNotConfiguredError,
  qrisQrData,
  qrisQrImageUrl,
  sanitizeMidtransBody,
} from "./midtrans";
import { swallowPersistError } from "./service";
import type { Payment } from "@memori-abadi/database";
import { toView } from "./service";

const CHARGE = {
  actions: [
    { name: "generate-qr-code", method: "GET", url: "https://api.sandbox.midtrans.com/v2/qris/abc/qr-code" },
    { name: "generate-qr-code-v2", method: "GET", url: "https://api.sandbox.midtrans.com/v4/qris/abc/qr-code" },
  ],
  qr_string: "00020101021226TEST",
};

describe("qrisQrImageUrl / qrisQrData", () => {
  it("extracts generate-qr-code URL and optional qr_string from a real-shaped Midtrans charge", () => {
    assert.equal(qrisQrImageUrl(CHARGE), "https://api.sandbox.midtrans.com/v2/qris/abc/qr-code");
    assert.equal(qrisQrData(CHARGE), "00020101021226TEST");
  });

  it("falls back to generate-qr-code-v2 when generate-qr-code is absent", () => {
    assert.equal(
      qrisQrImageUrl({
        actions: [{ name: "generate-qr-code-v2", method: "GET", url: "https://api.midtrans.com/v4/qris/x/qr-code" }],
      }),
      "https://api.midtrans.com/v4/qris/x/qr-code",
    );
  });

  it("does not invent EMV data or non-http actions", () => {
    assert.equal(qrisQrData({}), null);
    assert.equal(qrisQrData({ qr_string: "   " }), null);
    assert.equal(qrisQrImageUrl({ actions: [{ name: "generate-qr-code", method: "GET", url: "not-a-url" }] }), null);
    assert.equal(qrisQrImageUrl({ actions: [] }), null);
  });
});

describe("createPaymentRequestSchema", () => {
  it("rejects invalid amounts", () => {
    assert.equal(createPaymentRequestSchema.safeParse({ reference: "ref-12345678", amount: 999 }).success, false);
    assert.equal(createPaymentRequestSchema.safeParse({ reference: "ref-12345678", amount: 10_000_001 }).success, false);
    assert.equal(createPaymentRequestSchema.safeParse({ reference: "short", amount: 35000 }).success, false);
    assert.equal(createPaymentRequestSchema.safeParse({ reference: "ref-12345678", amount: 35000 }).success, true);
  });
});

describe("notificationSignatureMatches", () => {
  it("accepts SHA512(order_id + status_code + gross_amount + serverKey)", () => {
    const serverKey = "SB-test-server-key";
    const sig = midtransNotificationSignature("S2S-1", "200", "35000.00", serverKey);
    assert.equal(
      notificationSignatureMatches(
        { order_id: "S2S-1", status_code: "200", gross_amount: "35000.00", signature_key: sig },
        serverKey,
      ),
      true,
    );
  });

  it("rejects a missing or wrong signature", () => {
    const serverKey = "SB-test-server-key";
    assert.equal(
      notificationSignatureMatches(
        { order_id: "S2S-1", status_code: "200", gross_amount: "35000.00" },
        serverKey,
      ),
      false,
    );
    assert.equal(
      notificationSignatureMatches(
        {
          order_id: "S2S-1",
          status_code: "200",
          gross_amount: "35000.00",
          signature_key: "00".repeat(64),
        },
        serverKey,
      ),
      false,
    );
  });
});

describe("toView", () => {
  it("maps stored Midtrans URL/string without fabricating QR data", () => {
    const view = toView({
      id: "pay-1",
      clientReference: "ref-12345678",
      orderId: "S2S-1",
      status: "PENDING",
      amount: 35000,
      qrImageUrl: "https://api.sandbox.midtrans.com/v2/qris/abc/qr-code",
      qrString: "000201",
      expiresAt: new Date("2026-01-01T00:00:00.000Z"),
      paidAt: null,
    } as Payment);
    assert.equal(view.paymentId, "pay-1");
    assert.equal(view.clientReference, "ref-12345678");
    assert.equal(view.qrCodeUrl, "https://api.sandbox.midtrans.com/v2/qris/abc/qr-code");
    assert.equal(view.qrCodeData, "000201");
    assert.equal(view.qrImageUrl, view.qrCodeUrl);
    assert.equal(view.qrString, view.qrCodeData);
  });

  it("leaves qrCodeData null when Midtrans did not send qr_string", () => {
    const view = toView({
      id: "pay-2",
      clientReference: "ref-abcdefg",
      orderId: "S2S-2",
      status: "PENDING",
      amount: 35000,
      qrImageUrl: "https://api.sandbox.midtrans.com/v2/qris/abc/qr-code",
      qrString: null,
      expiresAt: null,
      paidAt: null,
    } as Payment);
    assert.equal(view.qrCodeData, null);
    assert.ok(view.qrCodeUrl);
  });
});

describe("sanitizeMidtransBody / describeMidtransFailure", () => {
  it("redacts credential-like fields and keeps status text", () => {
    const cleaned = sanitizeMidtransBody({
      status_code: "403",
      status_message: "Forbidden",
      server_key: "SB-Mid-server-secret",
      authorization: "Basic abc",
    }) as Record<string, unknown>;
    assert.equal(cleaned["status_code"], "403");
    assert.equal(cleaned["status_message"], "Forbidden");
    assert.equal(cleaned["server_key"], "[redacted]");
    assert.equal(cleaned["authorization"], "[redacted]");
  });

  it("includes endpoint, environment, order id, and content-type without a server key", () => {
    const err = new MidtransError("Access denied", "403", { status_message: "Access denied" }, {
      httpStatus: 403,
      endpoint: "https://api.sandbox.midtrans.com/v2/charge",
      environment: "SANDBOX",
      orderId: "S2S-261220-ABC",
      contentType: "application/json",
      correlationId: "corr-403",
      requestHeaders: { Accept: "application/json", "Content-Type": "application/json", Authorization: "Basic [redacted]" },
    });
    const desc = describeMidtransFailure(err);
    assert.equal(desc["httpStatus"], 403);
    assert.equal(desc["endpoint"], "https://api.sandbox.midtrans.com/v2/charge");
    assert.equal(desc["environment"], "SANDBOX");
    assert.equal(desc["orderId"], "S2S-261220-ABC");
    assert.equal(desc["contentType"], "application/json");
    assert.equal(desc["correlationId"], "corr-403");
    assert.deepEqual(desc["body"], { status_message: "Access denied" });
    assert.deepEqual(desc["requestHeaders"], {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: "Basic [redacted]",
    });
    assert.equal(JSON.stringify(desc).includes("SB-Mid-server"), false);
  });
});

describe("normalizeMidtransServerKey / midtransBasicAuthValue", () => {
  it("trims whitespace and encodes Basic Auth once as ServerKey:", () => {
    const key = "SB-Mid-server-abc";
    assert.equal(normalizeMidtransServerKey(`\n${key} \r\n`), key);
    assert.equal(midtransBasicAuthValue(` ${key} `), Buffer.from(`${key}:`, "utf8").toString("base64"));
    assert.notEqual(midtransBasicAuthValue(key), Buffer.from(Buffer.from(`${key}:`).toString("base64")).toString("base64"));
  });

  it("rejects Client Keys and pre-built Basic headers", () => {
    assert.throws(() => normalizeMidtransServerKey("SB-Mid-client-xyz"), PaymentNotConfiguredError);
    assert.throws(() => normalizeMidtransServerKey("Basic Zm9vOg=="), PaymentNotConfiguredError);
  });
});

describe("midtransKeyFingerprint", () => {
  const hmacKey = Buffer.alloc(32, 7);
  it("is stable for the same key and differs across keys", () => {
    const a = midtransKeyFingerprint("SB-Mid-server-aaa", hmacKey);
    const b = midtransKeyFingerprint(" SB-Mid-server-aaa\n", hmacKey);
    const c = midtransKeyFingerprint("SB-Mid-server-bbb", hmacKey);
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.equal(a.length, 16);
    assert.equal(JSON.stringify(a).includes("SB-Mid-server"), false);
    assert.equal(midtransKeyClass("SB-Mid-server-aaa"), "SB-Mid-server");
  });
});

describe("swallowPersistError", () => {
  it("does not hide the original error when logging fails", async () => {
    await swallowPersistError(async () => {
      throw new Error("db down");
    });
    const original = new MidtransError("Access denied", "403", { error: "Access denied" });
    try {
      await swallowPersistError(async () => {
        throw new Error("db down");
      });
      throw original;
    } catch (err) {
      assert.equal(err, original);
    }
  });
});
