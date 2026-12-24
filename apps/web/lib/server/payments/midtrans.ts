import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import type { MidtransEnvironment, Organization, Payment, PaymentMode } from "@memori-abadi/database";
import { decryptSecret, parseSecretsKey } from "@memori-abadi/security";

/** Midtrans Core API (QRIS). Endpoints as in Midtrans's official client libraries. */
const BASE_URL: Record<MidtransEnvironment, string> = {
  SANDBOX: "https://api.sandbox.midtrans.com",
  PRODUCTION: "https://api.midtrans.com",
};

export type MidtransCredentials = {
  serverKey: string;
  environment: MidtransEnvironment;
  /** Current Signature Secret Key for this account. Never log. */
  signatureSecret: string | null;
};

export type NotificationHmacSource =
  | "signature_secret"
  | "signature_secret_previous"
  | "signature_secret_snapshot"
  | "server_key_legacy";

export type NotificationHmacCandidate = {
  key: string;
  source: NotificationHmacSource;
};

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

/**
 * Signature Secret as Midtrans expects it. Legacy accounts may still use a Server-Key-shaped value.
 * Client Keys are rejected. Never logs the secret.
 */
export function normalizeMidtransSignatureSecret(raw: string): string {
  const key = raw.trim();
  if (!key) throw new PaymentNotConfiguredError("Midtrans Signature Secret Key is empty");
  if (/^basic\s+/i.test(key)) {
    throw new PaymentNotConfiguredError("Enter the Signature Secret Key itself, not an Authorization header");
  }
  if (/^sb-mid-client-/i.test(key) || /^mid-client-/i.test(key) || /mid-client/i.test(key)) {
    throw new PaymentNotConfiguredError("That is a Client Key. Paste the Signature Secret Key from MAP → Settings → Access Keys.");
  }
  return key;
}

/** Hours to keep the previous Signature Secret after rotation. Default 24, clamped to 1–168. */
export function signatureRotationHours(): number {
  const raw = Number(process.env["MIDTRANS_SIGNATURE_ROTATION_HOURS"] ?? "24");
  if (!Number.isFinite(raw)) return 24;
  return Math.min(168, Math.max(1, Math.floor(raw)));
}

export function signatureRotationExpiry(now = new Date()): Date {
  return new Date(now.getTime() + signatureRotationHours() * 60 * 60 * 1000);
}

function previousSecretActive(expiresAt: Date | string | null | undefined, now: Date): boolean {
  if (!expiresAt) return false;
  const t = expiresAt instanceof Date ? expiresAt.getTime() : Date.parse(String(expiresAt));
  return Number.isFinite(t) && t > now.getTime();
}

export function secretsKey(): Buffer {
  const raw = process.env["SECRETS_KEY"];
  if (!raw) throw new PaymentNotConfiguredError("SECRETS_KEY is not set");
  return parseSecretsKey(raw);
}

function centralSignatureSecret(): string | null {
  const raw = process.env["MIDTRANS_SIGNATURE_SECRET_KEY"]?.trim();
  if (!raw) return null;
  return normalizeMidtransSignatureSecret(raw);
}

function centralPreviousSignatureSecret(now = new Date()): string | null {
  const raw = process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS"]?.trim();
  if (!raw) return null;
  if (!previousSecretActive(process.env["MIDTRANS_SIGNATURE_SECRET_KEY_PREVIOUS_EXPIRES_AT"], now)) return null;
  return normalizeMidtransSignatureSecret(raw);
}

function requireCentralSignatureSecret(): string {
  const secret = centralSignatureSecret();
  if (!secret) {
    throw new PaymentNotConfiguredError("Central Midtrans account is not configured (MIDTRANS_SIGNATURE_SECRET_KEY)");
  }
  return secret;
}

function decryptSignatureSecret(sealed: string | null | undefined): string | null {
  if (!sealed) return null;
  const plain = decryptSecret(sealed, secretsKey()).trim();
  return plain ? plain : null;
}

function withSignatureSecret(creds: Omit<MidtransCredentials, "signatureSecret">, signatureSecret: string | null): MidtransCredentials {
  return { ...creds, signatureSecret };
}

function requireOwnSignatureSecret(sealed: string | null | undefined): string {
  const secret = decryptSignatureSecret(sealed);
  if (!secret) {
    throw new PaymentNotConfiguredError("This owner has not entered their Midtrans Signature Secret Key yet");
  }
  return normalizeMidtransSignatureSecret(secret);
}

/** Which Midtrans account an organization's booths charge into (current tenant settings). */
export function credentialsFor(
  org: Pick<Organization, "paymentMode" | "midtransServerKeyEnc" | "midtransSignatureSecretEnc" | "midtransEnvironment">,
): MidtransCredentials {
  if (org.paymentMode === "CENTRAL") {
    const serverKey = process.env["MIDTRANS_SERVER_KEY"];
    if (!serverKey) throw new PaymentNotConfiguredError("Central Midtrans account is not configured (MIDTRANS_SERVER_KEY)");
    return withSignatureSecret(
      {
        serverKey: normalizeMidtransServerKey(serverKey),
        environment: process.env["MIDTRANS_ENVIRONMENT"] === "production" ? "PRODUCTION" : "SANDBOX",
      },
      requireCentralSignatureSecret(),
    );
  }
  if (!org.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This owner has not entered their Midtrans server key yet");
  }
  return withSignatureSecret(
    {
      serverKey: normalizeMidtransServerKey(decryptSecret(org.midtransServerKeyEnc, secretsKey())),
      environment: org.midtransEnvironment,
    },
    requireOwnSignatureSecret(org.midtransSignatureSecretEnc),
  );
}

/**
 * Credentials for an existing payment. Uses the payment's stored mode/environment and encrypted
 * key snapshot so later tenant settings changes cannot redirect status/cancel probes.
 * GET Status uses the Server Key only. Webhook HMAC candidates are resolved separately.
 */
export function credentialsForPayment(
  payment: Pick<Payment, "mode" | "environment" | "midtransServerKeyEnc" | "midtransSignatureSecretEnc">,
  org?: Pick<Organization, "midtransSignatureSecretEnc"> | null,
): MidtransCredentials {
  if (payment.mode === "CENTRAL") {
    const serverKey = process.env["MIDTRANS_SERVER_KEY"];
    if (!serverKey) throw new PaymentNotConfiguredError("Central Midtrans account is not configured (MIDTRANS_SERVER_KEY)");
    return withSignatureSecret(
      { serverKey: normalizeMidtransServerKey(serverKey), environment: payment.environment },
      centralSignatureSecret(),
    );
  }
  if (!payment.midtransServerKeyEnc) {
    throw new PaymentNotConfiguredError("This payment has no stored Midtrans credentials");
  }
  return withSignatureSecret(
    {
      serverKey: normalizeMidtransServerKey(decryptSecret(payment.midtransServerKeyEnc, secretsKey())),
      environment: payment.environment,
    },
    decryptSignatureSecret(payment.midtransSignatureSecretEnc) ?? decryptSignatureSecret(org?.midtransSignatureSecretEnc),
  );
}

function pushHmacCandidate(
  out: NotificationHmacCandidate[],
  key: string | null | undefined,
  source: NotificationHmacSource,
): void {
  const value = key?.trim();
  if (!value) return;
  if (out.some((c) => c.key === value)) return;
  out.push({ key: value, source });
}

/**
 * Permitted webhook HMAC keys for this payment.
 * New payments: Signature Secret only (current, snapshot, unexpired previous).
 * Legacy payments (`midtransLegacyServerKeyHmac`): historical Server Key is also accepted.
 */
export function notificationHmacCandidates(
  payment: Pick<
    Payment,
    "mode" | "midtransServerKeyEnc" | "midtransSignatureSecretEnc" | "midtransLegacyServerKeyHmac"
  >,
  org?: Pick<
    Organization,
    "midtransSignatureSecretEnc" | "midtransPrevSignatureSecretEnc" | "midtransPrevSignatureSecretExpiresAt"
  > | null,
  now = new Date(),
): NotificationHmacCandidate[] {
  const out: NotificationHmacCandidate[] = [];
  if (payment.mode === "CENTRAL") {
    pushHmacCandidate(out, centralSignatureSecret(), "signature_secret");
    pushHmacCandidate(out, centralPreviousSignatureSecret(now), "signature_secret_previous");
    if (payment.midtransLegacyServerKeyHmac) {
      const serverKey = process.env["MIDTRANS_SERVER_KEY"];
      if (serverKey) pushHmacCandidate(out, normalizeMidtransServerKey(serverKey), "server_key_legacy");
    }
    return out;
  }

  pushHmacCandidate(out, decryptSignatureSecret(payment.midtransSignatureSecretEnc), "signature_secret_snapshot");
  pushHmacCandidate(out, decryptSignatureSecret(org?.midtransSignatureSecretEnc), "signature_secret");
  if (previousSecretActive(org?.midtransPrevSignatureSecretExpiresAt, now)) {
    pushHmacCandidate(out, decryptSignatureSecret(org?.midtransPrevSignatureSecretEnc), "signature_secret_previous");
  }
  if (payment.midtransLegacyServerKeyHmac && payment.midtransServerKeyEnc) {
    pushHmacCandidate(
      out,
      normalizeMidtransServerKey(decryptSecret(payment.midtransServerKeyEnc, secretsKey())),
      "server_key_legacy",
    );
  }
  return out;
}

/**
 * HMAC key for HTTP notifications. Signature Secret only — Server Key is not a fallback here.
 * Legacy Server Key HMAC is selected only through notificationHmacCandidates.
 */
export function notificationHmacKey(creds: MidtransCredentials): {
  key: string;
  source: "signature_secret";
} {
  if (!creds.signatureSecret) {
    throw new PaymentNotConfiguredError("Midtrans Signature Secret Key is not configured");
  }
  return { key: creds.signatureSecret, source: "signature_secret" };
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
 * HTTP notification HMAC: SHA512(order_id + status_code + gross_amount + hmacKey).
 * hmacKey is a Signature Secret Key, or the historical Server Key only for legacy payments.
 */
export function midtransNotificationSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  hmacKey: string,
): string {
  return createHash("sha512").update(`${orderId}${statusCode}${grossAmount}${hmacKey}`).digest("hex");
}

export type MidtransNotificationBody = {
  order_id?: unknown;
  status_code?: unknown;
  gross_amount?: unknown;
  signature_key?: unknown;
};

export function notificationSignatureMatches(
  body: MidtransNotificationBody,
  hmacKey: string,
): boolean {
  const orderId = typeof body.order_id === "string" ? body.order_id : "";
  const statusCode = typeof body.status_code === "string" ? body.status_code : "";
  const grossAmount = typeof body.gross_amount === "string" ? body.gross_amount : "";
  const provided = typeof body.signature_key === "string" ? body.signature_key.trim() : "";
  if (!orderId || !statusCode || !grossAmount || !provided) return false;
  const expected = midtransNotificationSignature(orderId, statusCode, grossAmount, hmacKey);
  try {
    const a = Buffer.from(provided, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length === 0 || a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Constant-time compare against every permitted candidate. Does not short-circuit. */
export function notificationSignatureMatchesAny(
  body: MidtransNotificationBody,
  candidates: NotificationHmacCandidate[],
): { matched: boolean; source: NotificationHmacSource | null } {
  let matched = false;
  let source: NotificationHmacSource | null = null;
  for (const candidate of candidates) {
    if (notificationSignatureMatches(body, candidate.key)) {
      matched = true;
      if (!source) source = candidate.source;
    }
  }
  return { matched, source };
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
  const base = process.env["PUBLIC_BASE_URL"]?.trim();
  if (!base) return null;
  return `${base.replace(/\/+$/, "")}/api/midtrans/notification`;
}

export const DEFAULT_QRIS_ACQUIRER = "gopay";
export const QRIS_ACQUIRERS = ["gopay", "airpay shopee"] as const;
export type QrisAcquirer = (typeof QRIS_ACQUIRERS)[number];

/** Production default is GoPay. Pass `airpay shopee` only for diagnostic charges. */
export function resolveQrisAcquirer(requested?: string | null): QrisAcquirer {
  const value = requested?.trim().toLowerCase();
  if (value === "airpay shopee" || value === "airpay" || value === "shopeepay") return "airpay shopee";
  return DEFAULT_QRIS_ACQUIRER;
}

export function qrisChargePayload(input: {
  orderId: string;
  amount: number;
  expiryMinutes: number;
  itemName: string;
  acquirer?: string | null;
}) {
  return {
    payment_type: "qris",
    transaction_details: { order_id: input.orderId, gross_amount: input.amount },
    item_details: [{ id: "photobooth", price: input.amount, quantity: 1, name: input.itemName.slice(0, 50) }],
    qris: { acquirer: resolveQrisAcquirer(input.acquirer) },
    custom_expiry: { expiry_duration: input.expiryMinutes, unit: "minute" },
  };
}

export function chargeQris(
  creds: MidtransCredentials,
  input: { orderId: string; amount: number; expiryMinutes: number; itemName: string; acquirer?: string | null },
): Promise<MidtransTransaction> {
  const notify = notificationUrl();
  return call(
    creds,
    "POST",
    "/v2/charge",
    qrisChargePayload(input),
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
