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
  normalizeMidtransSignatureSecret,
  notificationHmacCandidates,
  notificationHmacKey,
  notificationSignatureMatches,
  notificationSignatureMatchesAny,
  notificationUrl,
  PaymentNotConfiguredError,
  qrisChargePayload,
  qrisQrData,
  qrisQrImageUrl,
  resolveQrisAcquirer,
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

describe("qrisChargePayload / resolveQrisAcquirer", () => {
  it("defaults to gopay and does not switch acquirer unless requested", () => {
    const body = qrisChargePayload({
      orderId: "S2S-TEST",
      amount: 35000,
      expiryMinutes: 10,
      itemName: "Photobooth session",
    });
    assert.equal(body.payment_type, "qris");
    assert.deepEqual(body.qris, { acquirer: "gopay" });
    assert.equal(resolveQrisAcquirer(undefined), "gopay");
    assert.equal(resolveQrisAcquirer("airpay shopee"), "airpay shopee");
  });
});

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

describe("notificationUrl", () => {
  it("appends the webhook path without duplicate slashes and stays unset without PUBLIC_BASE_URL", () => {
    const prev = process.env["PUBLIC_BASE_URL"];
    try {
      delete process.env["PUBLIC_BASE_URL"];
      assert.equal(notificationUrl(), null);
      process.env["PUBLIC_BASE_URL"] = "https://memoriabadi.com/";
      assert.equal(notificationUrl(), "https://memoriabadi.com/api/midtrans/notification");
      process.env["PUBLIC_BASE_URL"] = "https://memoriabadi.com";
      assert.equal(notificationUrl(), "https://memoriabadi.com/api/midtrans/notification");
    } finally {
      if (prev === undefined) delete process.env["PUBLIC_BASE_URL"];
      else process.env["PUBLIC_BASE_URL"] = prev;
    }
  });
});

describe("notificationSignatureMatches", () => {
  it("accepts SHA512(order_id + status_code + gross_amount + hmacKey)", () => {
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

  it("uses Signature Secret Key only when it differs from the Server Key", () => {
    const serverKey = "SB-Mid-server-api";
    const secret = "signature-secret-distinct";
    const hmac = notificationHmacKey({
      serverKey,
      environment: "SANDBOX",
      signatureSecret: secret,
    });
    assert.equal(hmac.source, "signature_secret");
    const body = {
      order_id: "S2S-1",
      status_code: "200",
      gross_amount: "35000.00",
      signature_key: midtransNotificationSignature("S2S-1", "200", "35000.00", secret),
    };
    assert.equal(notificationSignatureMatches(body, hmac.key), true);
    assert.equal(
      notificationSignatureMatches(body, serverKey),
      false,
    );
  });

  it("does not fall back to the Server Key when Signature Secret is missing", () => {
    assert.throws(
      () => notificationHmacKey({ serverKey: "SB-Mid-server-api", environment: "SANDBOX", signatureSecret: null }),
      PaymentNotConfiguredError,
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

describe("normalizeMidtransSignatureSecret", () => {
  it("allows a legacy Server-Key-shaped Signature Secret and rejects Client Keys", () => {
    assert.equal(normalizeMidtransSignatureSecret(" SB-Mid-server-legacy-secret "), "SB-Mid-server-legacy-secret");
    assert.equal(normalizeMidtransSignatureSecret("Mid-server-legacy-secret"), "Mid-server-legacy-secret");
    assert.throws(() => normalizeMidtransSignatureSecret("SB-Mid-client-xyz"), PaymentNotConfiguredError);
    assert.throws(() => normalizeMidtransSignatureSecret("Mid-client-xyz"), PaymentNotConfiguredError);
  });
});

describe("notificationHmacCandidates", () => {
  const prevEnv = {
    current: process.env["MIDTRANS_SIGNATURE_SECRET_KEY"],
    previous: process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"],
    expires: process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"],
    server: process.env["MIDTRANS_SERVER_KEY"],
  };

  function restoreEnv(): void {
    for (const [key, value] of [
      ["MIDTRANS_SIGNATURE_SECRET_KEY", prevEnv.current],
      ["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS", prevEnv.previous],
      ["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT", prevEnv.expires],
      ["MIDTRANS_SERVER_KEY", prevEnv.server],
    ] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }

  it("accepts CENTRAL current and unexpired previous secrets", () => {
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY"] = "central-current-secret";
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"] = "central-previous-secret";
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"] = new Date(Date.now() + 60_000).toISOString();
    process.env["MIDTRANS_SERVER_KEY"] = "SB-Mid-server-central";
    try {
      const candidates = notificationHmacCandidates({
        mode: "CENTRAL",
        midtransServerKeyEnc: null,
        midtransSignatureSecretEnc: null,
        midtransLegacyServerKeyHmac: false,
      });
      assert.deepEqual(
        candidates.map((c) => c.source),
        ["signature_secret", "signature_secret_previous"],
      );
      const body = {
        order_id: "S2S-1",
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature("S2S-1", "200", "35000.00", "central-previous-secret"),
      };
      assert.equal(notificationSignatureMatchesAny(body, candidates).matched, true);
    } finally {
      restoreEnv();
    }
  });

  it("rejects CENTRAL previous secret after expiration and does not use Server Key for new payments", () => {
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY"] = "central-current-secret";
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"] = "central-previous-secret";
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"] = new Date(Date.now() - 60_000).toISOString();
    process.env["MIDTRANS_SERVER_KEY"] = "SB-Mid-server-central";
    try {
      const candidates = notificationHmacCandidates({
        mode: "CENTRAL",
        midtransServerKeyEnc: null,
        midtransSignatureSecretEnc: null,
        midtransLegacyServerKeyHmac: false,
      });
      assert.deepEqual(
        candidates.map((c) => c.key),
        ["central-current-secret"],
      );
      const body = {
        order_id: "S2S-1",
        status_code: "200",
        gross_amount: "35000.00",
        signature_key: midtransNotificationSignature("S2S-1", "200", "35000.00", "SB-Mid-server-central"),
      };
      assert.equal(notificationSignatureMatchesAny(body, candidates).matched, false);
    } finally {
      restoreEnv();
    }
  });

  it("uses CENTRAL Server Key HMAC only for legacy payments", () => {
    process.env["MIDTRANS_SIGNATURE_SECRET_KEY"] = "central-current-secret";
    delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"];
    delete process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"];
    process.env["MIDTRANS_SERVER_KEY"] = "SB-Mid-server-central";
    try {
      const candidates = notificationHmacCandidates({
        mode: "CENTRAL",
        midtransServerKeyEnc: null,
        midtransSignatureSecretEnc: null,
        midtransLegacyServerKeyHmac: true,
      });
      assert.equal(
        candidates.some((c) => c.source === "server_key_legacy" && c.key === "SB-Mid-server-central"),
        true,
      );
    } finally {
      restoreEnv();
    }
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
