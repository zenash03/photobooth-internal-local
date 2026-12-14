/** Midtrans transaction_status -> our PaymentStatus, and which changes are allowed. Pure; see status-rules.test.ts. */

export type PaymentStatusName = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED" | "FAILED" | "REFUNDED";

/** Returns null for states that should not change our record (e.g. "deny", which Midtrans allows to be retried). */
export function mapMidtransStatus(transactionStatus: string | undefined, fraudStatus?: string): PaymentStatusName | null {
  switch (transactionStatus) {
    case "settlement":
      return "PAID";
    case "capture":
      return fraudStatus === "challenge" ? "PENDING" : "PAID";
    case "pending":
      return "PENDING";
    case "expire":
      return "EXPIRED";
    case "cancel":
      return "CANCELLED";
    case "failure":
      return "FAILED";
    case "refund":
    case "partial_refund":
    case "chargeback":
    case "partial_chargeback":
      return "REFUNDED";
    default:
      return null; // deny, authorize, unknown
  }
}

const RANK: Record<PaymentStatusName, number> = {
  PENDING: 0,
  EXPIRED: 1,
  CANCELLED: 1,
  FAILED: 1,
  PAID: 2,
  REFUNDED: 3,
};

/**
 * Notifications can arrive late or out of order. Only move forward: a late "pending" never undoes
 * "paid", but a late "settlement" does turn an expired/cancelled payment into paid (Midtrans is the truth).
 */
export function nextStatus(current: PaymentStatusName, incoming: PaymentStatusName | null): PaymentStatusName {
  if (!incoming) return current;
  return RANK[incoming] > RANK[current] ? incoming : current;
}

export function isFinal(status: PaymentStatusName): boolean {
  return status !== "PENDING";
}
