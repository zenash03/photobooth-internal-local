import { createHash } from "node:crypto";
import type { CreatePaymentRequest } from "@memori-abadi/contracts";
import type { Payment, PaymentStatus } from "@memori-abadi/database";
import { mapMidtransStatus, nextStatus, type PaymentStatusName } from "./status-rules";
import type { MidtransTransaction } from "./midtrans";

/** How long a charge attempt holds the DB lock (covers Midtrans's 15s timeout + slack). */
export const CHARGE_LOCK_MS = 45_000;

export class PaymentConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentConflictError";
  }
}

/** Midtrans QRIS image URL and/or EMV string already stored — do not charge again. */
export function hasUsableQris(payment: Pick<Payment, "qrImageUrl" | "qrString">): boolean {
  return Boolean(payment.qrImageUrl || payment.qrString);
}

/** A payment that already has a usable QR or a settled outcome must not start a new charge. */
export function shouldReturnExistingPayment(payment: Payment): boolean {
  if (payment.status === "PAID" || payment.status === "REFUNDED") return true;
  if (payment.status === "EXPIRED" || payment.status === "CANCELLED") return true;
  if (payment.status === "PENDING" && hasUsableQris(payment)) return true;
  return false;
}

/** True while another worker is (or may still be) charging Midtrans for this row. */
export function isChargeInFlight(payment: Payment, now = new Date()): boolean {
  if (payment.status !== "PENDING" || hasUsableQris(payment)) return false;
  if (!payment.chargeLockUntil) return false;
  return payment.chargeLockUntil.getTime() > now.getTime();
}

/**
 * Failed charges and abandoned PENDING rows (lock expired, still no QR) may be retried after
 * Midtrans is probed. A live charge lock is never retryable — missing QR alone is not failure.
 * Auth/permission (401/403) and validation failures must not start another charge.
 */
export function isChargeRetryable(
  payment: Payment,
  now = new Date(),
  lastAttemptRetryable: boolean | null = true,
): boolean {
  if (payment.status === "FAILED") return lastAttemptRetryable !== false;
  if (payment.status === "PENDING" && !hasUsableQris(payment) && !isChargeInFlight(payment, now)) return true;
  return false;
}

export type ProviderProbe =
  | { kind: "found"; tx: MidtransTransaction }
  | { kind: "not_found" }
  | { kind: "unreachable"; error: unknown };

/** Decide whether a known Midtrans transaction means we must not issue a new charge. */
export function providerBlocksNewCharge(tx: MidtransTransaction): boolean {
  const mapped = mapMidtransStatus(tx.transaction_status, tx.fraud_status);
  if (mapped === "PAID" || mapped === "PENDING" || mapped === "REFUNDED") return true;
  return false;
}

export function isProviderNotFound(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const statusCode = "statusCode" in err ? String((err as { statusCode: unknown }).statusCode) : "";
  return statusCode === "404";
}

export function isProviderTimeout(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "TimeoutError" || err.name === "AbortError" || /timeout|aborted/i.test(err.message);
}

export type ChargeFailureKind = "timeout" | "permission" | "validation" | "temporary" | "rejected";

function midtransHttpStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  if ("context" in err && err.context && typeof err.context === "object" && "httpStatus" in err.context) {
    const n = Number((err.context as { httpStatus: unknown }).httpStatus);
    return Number.isFinite(n) ? n : null;
  }
  if ("statusCode" in err) {
    const n = Number((err as { statusCode: unknown }).statusCode);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

export function classifyChargeFailure(err: unknown): ChargeFailureKind {
  if (isProviderTimeout(err)) return "timeout";
  const http = midtransHttpStatus(err);
  if (http === 401 || http === 403) return "permission";
  if (http === 400 || http === 402 || http === 404 || http === 405 || http === 406 || http === 409 || http === 412 || http === 413 || http === 415 || http === 422) {
    return "validation";
  }
  if (http !== null && http >= 500) return "temporary";
  if (http === 408 || http === 429) return "temporary";
  return "rejected";
}

export function chargeFailureRetryable(kind: ChargeFailureKind): boolean {
  return kind === "timeout" || kind === "temporary";
}

/** Statuses that may be claimed for a charge retry via conditional update. */
export const RETRY_CLAIM_STATUSES: PaymentStatus[] = ["FAILED", "PENDING"];

export function claimRetryWhere(paymentId: string, now = new Date()) {
  return {
    id: paymentId,
    status: { in: RETRY_CLAIM_STATUSES },
    qrString: null as null,
    qrImageUrl: null as null,
    OR: [{ chargeLockUntil: null }, { chargeLockUntil: { lte: now } }],
  };
}

export function chargeLockUntil(now = new Date(), ttlMs = CHARGE_LOCK_MS): Date {
  return new Date(now.getTime() + ttlMs);
}

/**
 * Deterministic fingerprint of immutable create-payment fields.
 * Same reference + same fingerprint → idempotent resume. Different fingerprint → conflict.
 */
export function paymentRequestFingerprint(
  input: Pick<CreatePaymentRequest, "amount" | "description" | "sessionId" | "frameName" | "printQuantity">,
): string {
  const desc = input.description ?? "";
  const session = input.sessionId ?? "";
  const frame = input.frameName ?? "";
  const base = `v1|${input.amount}|${desc}|${session}|${frame}`;
  const payload = input.printQuantity === undefined ? base : `${base}|${input.printQuantity}`;
  return createHash("sha256").update(payload).digest("hex");
}

export type ApplyStatusDecision = {
  next: PaymentStatusName;
  recordEvent: boolean;
};

/** Webhook/status apply: always record the probe; only advance status forward. */
export function decideApplyStatus(
  current: PaymentStatusName,
  tx: MidtransTransaction,
): ApplyStatusDecision {
  const incoming = mapMidtransStatus(tx.transaction_status, tx.fraud_status);
  return { next: nextStatus(current, incoming), recordEvent: true };
}
