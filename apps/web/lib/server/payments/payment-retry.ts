import type { Payment, PaymentStatus } from "@snap2snap/database";
import { mapMidtransStatus, nextStatus, type PaymentStatusName } from "./status-rules";
import type { MidtransTransaction } from "./midtrans";

/** A payment that already has a usable QR or a settled outcome must not start a new charge. */
export function shouldReturnExistingPayment(payment: Payment): boolean {
  if (payment.status === "PAID" || payment.status === "REFUNDED") return true;
  if (payment.status === "EXPIRED" || payment.status === "CANCELLED") return true;
  if (payment.status === "PENDING" && payment.qrString) return true;
  return false;
}

/**
 * Failed charges and unfinished PENDING rows (no QR yet) may be retried with the same client
 * reference after Midtrans status is checked.
 */
export function isChargeRetryable(payment: Payment): boolean {
  if (payment.status === "FAILED") return true;
  if (payment.status === "PENDING" && !payment.qrString) return true;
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

export type ChargeFailureKind = "timeout" | "rejected";

export function classifyChargeFailure(err: unknown): ChargeFailureKind {
  return isProviderTimeout(err) ? "timeout" : "rejected";
}

/** Statuses that may be claimed for a charge retry via conditional update. */
export const RETRY_CLAIM_STATUSES: PaymentStatus[] = ["FAILED", "PENDING"];

export function claimRetryWhere(paymentId: string) {
  return {
    id: paymentId,
    status: { in: RETRY_CLAIM_STATUSES },
    qrString: null as null,
  };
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
