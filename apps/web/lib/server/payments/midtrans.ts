import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { MidtransEnvironment, Organization, Payment } from "@snap2snap/database";
import { decryptSecret, parseSecretsKey } from "@snap2snap/security";

/** Midtrans Core API (QRIS). Endpoints as in Midtrans's official client libraries. */
const BASE_URL: Record<MidtransEnvironment, string> = {
  SANDBOX: "https://api.sandbox.midtrans.com",
  PRODUCTION: "https://api.midtrans.com",
};

export type MidtransCredentials = { serverKey: string; environment: MidtransEnvironment };

export class PaymentNotConfiguredError extends Error {}
export class PaymentQrUnavailableError extends Error {
  constructor(message = "Midtrans did not return a QRIS image URL") {
    super(message);
    this.name = "PaymentQrUnavailableError";
  }
}
export class MidtransNotificationSignatureError extends Error {
  constructor(message = "Invalid Midtrans notification signature") {
    super(message);
    this.name = "MidtransNotificationSignatureError";
  }
}
export class MidtransError extends Error {
  constructor(
    message: string,
    readonly statusCode: string | null,
    readonly body: unknown,
  ) {
    super(message);
  }
}

export function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  if (!raw) throw new PaymentNotConfiguredError("SECRETS_KEY is not set");
  return parseSecretsKey(raw);
}

/** Which Midtrans account an organization's booths charge into (current tenant settings). */
export function credentialsFor(
  org: Pick<Organization, "paymentMode" | "midtransServerKeyEnc" | "midtransEnvironment">,
): MidtransCredentials {
  if (org.paymentMode === "CENTRAL") {
    const serverKey = process.env["MIDTRANS_SERVER_KEY"];
    if (!serverKey) throw new PaymentNotConfiguredError("Central Midtrans account is not configured (MIDTRANS_SERVER_KEY)");
    return {
      serverKey,
      environment: process.env["MIDTRANS_ENVIRONMENT"] === "production" ? "PRODUCTION" : "SANDBOX",
    };
  }
  if (!org.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This owner has not entered their Midtrans server key yet");
  }
  return { serverKey: decryptSecret(org.midtransServerKeyEnc, secretsKey()), environment: org.midtransEnvironment };
}

/**
 * Credentials for an existing payment. Uses the payment's stored mode/environment and encrypted
 * key snapshot so later tenant settings changes cannot redirect status/cancel/webhook probes.
 */
export function credentialsForPayment(
  payment: Pick<Payment, "mode" | "environment" | "midtransServerKeyEnc">,
): MidtransCredentials {
  if (payment.mode === "CENTRAL") {
    const serverKey = process.env["MIDTRANS_SERVER_KEY"];
    if (!serverKey) throw new PaymentNotConfiguredError("Central Midtrans account is not configured (MIDTRANS_SERVER_KEY)");
    return { serverKey, environment: payment.environment };
  }
  if (!payment.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This payment has no stored Midtrans credentials");
  }
  return {
    serverKey: decryptSecret(payment.midtransServerKeyEnc, secretsKey()),
    environment: payment.environment,
  };
}

function baseUrl(env: MidtransEnvironment): string {
  // Test hook: point at a local fake Midtrans. Never set in production.
  return process.env["MIDTRANS_API_BASE_URL"] || BASE_URL[env];
}

export type MidtransTransaction = {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  gross_amount?: string;
  payment_type?: string;
  transaction_status?: string;
  fraud_status?: string;
  transaction_time?: string;
  settlement_time?: string;
  expiry_time?: string;
  acquirer?: string;
  issuer?: string;
  qr_string?: string;
  signature_key?: string;
  actions?: Array<{ name: string; method: string; url: string }>;
};

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value);
}

/**
 * QRIS PNG URL from a Core API charge response.
 * Prefer `generate-qr-code`, then `generate-qr-code-v2`. Never synthesize a URL.
 */
export function qrisQrImageUrl(tx: Pick<MidtransTransaction, "actions">): string | null {
  const actions = tx.actions ?? [];
  const named = (name: string) => actions.find((a) => a.name === name && typeof a.url === "string" && isHttpUrl(a.url));
  return named("generate-qr-code")?.url ?? named("generate-qr-code-v2")?.url ?? null;
}

/** EMV `qr_string` only when Midtrans actually sent a non-empty value. */
export function qrisQrData(tx: Pick<MidtransTransaction, "qr_string">): string | null {
  const raw = tx.qr_string?.trim();
  return raw ? raw : null;
}

/** SHA512(order_id + status_code + gross_amount + serverKey) as Midtrans documents. */
export function midtransNotificationSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
): string {
  return createHash("sha512").update(`${orderId}${statusCode}${grossAmount}${serverKey}`).digest("hex");
}

export type MidtransNotificationBody = {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
};

export function notificationSignatureMatches(
  body: MidtransNotificationBody,
  serverKey: string,
): boolean {
  const orderId = typeof body.order_id === "string" ? body.order_id : "";
  const statusCode = typeof body.status_code === "string" ? body.status_code : "";
  const grossAmount = typeof body.gross_amount === "string" ? body.gross_amount : "";
  const provided = typeof body.signature_key === "string" ? body.signature_key.trim() : "";
  if (!orderId || !statusCode || !grossAmount || !provided) return false;
  const expected = midtransNotificationSignature(orderId, statusCode, grossAmount, serverKey);
  try {
    const a = Buffer.from(provided, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function call(
  creds: MidtransCredentials,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<MidtransTransaction> {
  const res = await fetch(baseUrl(creds.environment) + path, {
    method,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      authorization: `Basic ${Buffer.from(`${creds.serverKey}:`).toString("base64")}`,
      ...extraHeaders,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  let json: MidtransTransaction;
  try {
    json = (await res.json()) as MidtransTransaction;
  } catch {
    throw new MidtransError(`Midtrans returned HTTP ${res.status} without JSON`, String(res.status), null);
  }
  // Midtrans reports errors in the body's status_code, sometimes with HTTP 200. But a transaction's
  // own status also uses status_code (e.g. "407" for an expired one), so a body that carries a
  // transaction_status is a valid answer, whatever its code.
  const code = json.status_code ?? String(res.status);
  if (res.ok && json.transaction_status) return json;
  if (!res.ok || Number(code) >= 400) {
    throw new MidtransError(json.status_message ?? `Midtrans error ${code}`, code, json);
  }
  return json;
}

/** Order ids are unique across all owners and readable: S2S-YYMMDD-XXXXXXXXXX. */
export function newOrderId(now = new Date()): string {
  const d = now.toISOString().slice(2, 10).replace(/-/g, "");
  return `S2S-${d}-${randomBytes(8).toString("base64url").replace(/[-_]/g, "x").slice(0, 10).toUpperCase()}`;
}

export function notificationUrl(): string | null {
  const base = process.env["PUBLIC_BASE_URL"];
  return base ? `${base.replace(/\/$/, "")}/api/midtrans/notification` : null;
}

export function chargeQris(
  creds: MidtransCredentials,
  input: { orderId: string; amount: number; expiryMinutes: number; itemName: string },
): Promise<MidtransTransaction> {
  const notify = notificationUrl();
  return call(
    creds,
    "POST",
    "/v2/charge",
    {
      payment_type: "qris",
      transaction_details: { order_id: input.orderId, gross_amount: input.amount },
      item_details: [{ id: "photobooth", price: input.amount, quantity: 1, name: input.itemName.slice(0, 50) }],
      qris: { acquirer: "gopay" },
      custom_expiry: { expiry_duration: input.expiryMinutes, unit: "minute" },
    },
    // Our webhook is added next to whatever the account's dashboard already has.
    notify ? { "X-Append-Notification": notify } : {},
  );
}

export function getStatus(creds: MidtransCredentials, orderId: string): Promise<MidtransTransaction> {
  return call(creds, "GET", `/v2/${encodeURIComponent(orderId)}/status`);
}

export function cancelTransaction(creds: MidtransCredentials, orderId: string): Promise<MidtransTransaction> {
  return call(creds, "POST", `/v2/${encodeURIComponent(orderId)}/cancel`);
}

/** Check a server key: asking for an order that does not exist answers 404 with a valid key, 401 without. */
export async function checkServerKey(creds: MidtransCredentials): Promise<{ ok: boolean; message: string }> {
  try {
    await getStatus(creds, `S2S-KEYCHECK-${randomBytes(6).toString("hex")}`);
    return { ok: true, message: "Key accepted by Midtrans." };
  } catch (err) {
    if (err instanceof MidtransError && err.statusCode === "404") return { ok: true, message: "Key accepted by Midtrans." };
    if (err instanceof MidtransError && err.statusCode === "401") {
      return { ok: false, message: "Midtrans rejected this key. Check it, and that the environment (sandbox/production) matches." };
    }
    return { ok: false, message: `Could not reach Midtrans: ${err instanceof Error ? err.message : String(err)}` };
  }
}
