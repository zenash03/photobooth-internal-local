import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { MidtransEnvironment, Organization, Payment, PaymentMode } from "@memori-abadi/database";
import { decryptSecret, parseSecretsKey } from "@memori-abadi/security";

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
export type MidtransErrorContext = {
  httpStatus: number;
  endpoint: string;
  environment: MidtransEnvironment;
  orderId: string | null;
  contentType: string | null;
  correlationId: string;
  requestHeaders: { Accept: string; "Content-Type": string; Authorization: string };
};

export class MidtransError extends Error {
  constructor(
    message: string,
    readonly statusCode: string | null,
    readonly body: unknown,
    readonly context?: MidtransErrorContext,
  ) {
    super(message);
  }
}

const REDACT_KEY = /key|secret|authorization|password|token/i;

/** JSON-safe Midtrans body with credentials stripped. Safe to log. */
export function sanitizeMidtransBody(body: unknown): unknown {
  if (body === null || body === undefined) return body;
  if (typeof body !== "object") return body;
  const walk = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(walk);
    if (!value || typeof value !== "object") return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = REDACT_KEY.test(k) ? "[redacted]" : walk(v);
    }
    return out;
  };
  return walk(body);
}

/** Fields allowed in logs / operator errors. Never includes Server Key or Authorization. */
export function describeMidtransFailure(err: MidtransError): Record<string, unknown> {
  return {
    httpStatus: err.context?.httpStatus ?? null,
    statusCode: err.statusCode,
    message: err.message,
    endpoint: err.context?.endpoint ?? null,
    environment: err.context?.environment ?? null,
    orderId: err.context?.orderId ?? null,
    contentType: err.context?.contentType ?? null,
    correlationId: err.context?.correlationId ?? null,
    requestHeaders: err.context?.requestHeaders ?? null,
    body: sanitizeMidtransBody(err.body),
  };
}

/** Non-reversible identity of a Server Key. Safe to log. Never the key itself. */
export function midtransKeyFingerprint(serverKey: string, hmacKey: Buffer): string {
  return createHmac("sha256", hmacKey)
    .update("midtrans-server-key-fp-v1")
    .update(normalizeMidtransServerKey(serverKey))
    .digest("hex")
    .slice(0, 16);
}

export function midtransKeyClass(serverKey: string): "SB-Mid-server" | "Mid-server" | "other" {
  const key = serverKey.trim();
  if (key.startsWith("SB-Mid-server-")) return "SB-Mid-server";
  if (key.startsWith("Mid-server-")) return "Mid-server";
  return "other";
}

/** Safe credential resolution facts. Never includes the Server Key or Authorization. */
export function describeResolvedCredentials(input: {
  mode: PaymentMode;
  environment: MidtransEnvironment;
  serverKey: string;
  paymentEnc: string | null | undefined;
  orgEnc: string | null | undefined;
}): Record<string, unknown> {
  return {
    mode: input.mode,
    environment: input.environment,
    keyClass: midtransKeyClass(input.serverKey),
    fingerprint: midtransKeyFingerprint(input.serverKey, secretsKey()),
    snapshotMatchesOrg:
      input.mode !== "OWN"
        ? null
        : Boolean(input.paymentEnc) && Boolean(input.orgEnc) && input.paymentEnc === input.orgEnc,
    customApiBaseUrl: Boolean(process.env["MIDTRANS_API_BASE_URL"]),
  };
}

/**
 * Server Key as Midtrans expects it: trimmed, not a Client Key, not a pre-built Basic header.
 * Never logs the key.
 */
export function normalizeMidtransServerKey(raw: string): string {
  const key = raw.trim();
  if (!key) throw new PaymentNotConfiguredError("Midtrans server key is empty");
  if (/^basic\s+/i.test(key)) {
    throw new PaymentNotConfiguredError("Enter the Server Key itself, not an Authorization header");
  }
  if (/^sb-mid-client-/i.test(key) || /^mid-client-/i.test(key)) {
    throw new PaymentNotConfiguredError("That is a Client Key. Core API charge needs the Server Key (SB-Mid-server-… / Mid-server-…).");
  }
  return key;
}

/** Single Base64 of `ServerKey:` (empty password). Do not encode twice. */
export function midtransBasicAuthValue(serverKey: string): string {
  return Buffer.from(`${normalizeMidtransServerKey(serverKey)}:`, "utf8").toString("base64");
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
      serverKey: normalizeMidtransServerKey(serverKey),
      environment: process.env["MIDTRANS_ENVIRONMENT"] === "production" ? "PRODUCTION" : "SANDBOX",
    };
  }
  if (!org.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This owner has not entered their Midtrans server key yet");
  }
  return {
    serverKey: normalizeMidtransServerKey(decryptSecret(org.midtransServerKeyEnc, secretsKey())),
    environment: org.midtransEnvironment,
  };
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
    return { serverKey: normalizeMidtransServerKey(serverKey), environment: payment.environment };
  }
  if (!payment.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This payment has no stored Midtrans credentials");
  }
  return {
    serverKey: normalizeMidtransServerKey(decryptSecret(payment.midtransServerKeyEnc, secretsKey())),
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

/**
 * HTTP notification HMAC. Midtrans October 2026 Access Keys split Server Key (API Basic Auth)
 * from Signature Secret Key (webhook SHA512). We still hash with the stored Server Key because
 * tenants have nowhere to store a Signature Secret Key yet. Migrating requires: persist the
 * Signature Secret Key (encrypted, like the Server Key), verify HMAC with that secret, and keep
 * using Server Key only for Core API Authorization. Do not swap HMAC to a new secret without
 * that setting — existing notifications would all fail.
 */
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

function orderIdFromCall(path: string, body: unknown): string | null {
  if (body && typeof body === "object" && "transaction_details" in body) {
    const details = (body as { transaction_details?: { order_id?: unknown } }).transaction_details;
    if (typeof details?.order_id === "string") return details.order_id;
  }
  const status = /^\/v2\/([^/]+)\/(status|cancel)$/.exec(path);
  return status?.[1] ? decodeURIComponent(status[1]) : null;
}

async function call(
  creds: MidtransCredentials,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<MidtransTransaction> {
  const endpoint = baseUrl(creds.environment) + path;
  const accept = "application/json";
  const contentTypeReq = "application/json";
  const correlationId = randomUUID();
  const requestHeaders = {
    Accept: accept,
    "Content-Type": contentTypeReq,
    Authorization: "Basic [redacted]",
  };
  const res = await fetch(endpoint, {
    method,
    headers: {
      ...extraHeaders,
      Accept: accept,
      "Content-Type": contentTypeReq,
      Authorization: `Basic ${midtransBasicAuthValue(creds.serverKey)}`,
      "User-Agent": "MemoriAbadi-Cloud/midtrans",
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  const contentType = res.headers.get("content-type");
  const ctx: MidtransErrorContext = {
    httpStatus: res.status,
    endpoint,
    environment: creds.environment,
    orderId: orderIdFromCall(path, body),
    contentType,
    correlationId,
    requestHeaders,
  };
  let json: MidtransTransaction & { error?: unknown };
  try {
    json = (await res.json()) as MidtransTransaction & { error?: unknown };
  } catch {
    throw new MidtransError(`Midtrans returned HTTP ${res.status} without JSON`, String(res.status), null, ctx);
  }
  // Midtrans reports errors in the body's status_code, sometimes with HTTP 200. But a transaction's
  // own status also uses status_code (e.g. "407" for an expired one), so a body that carries a
  // transaction_status is a valid answer, whatever its code.
  const code = json.status_code ?? String(res.status);
  if (res.ok && json.transaction_status) return json;
  if (!res.ok || Number(code) >= 400) {
    const message =
      json.status_message ??
      (typeof json.error === "string" ? json.error : null) ??
      `Midtrans error ${code}`;
    throw new MidtransError(message, code, json, ctx);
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
    if (err instanceof MidtransError && (err.statusCode === "403" || err.context?.httpStatus === 403)) {
      return {
        ok: false,
        message:
          "Midtrans accepted the key format but returned 403 Forbidden. In MAP → Settings → Access Keys, this Server Key needs Core API permission Write (not Read or None).",
      };
    }
    return { ok: false, message: `Could not reach Midtrans: ${err instanceof Error ? err.message : String(err)}` };
  }
}
