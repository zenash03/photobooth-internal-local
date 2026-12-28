import type { PaymentStatus } from "@memori-abadi/database";
import { Signal, type SignalTone } from "@/components/photobox";

const STATUS: Record<PaymentStatus, { tone: SignalTone; label: string }> = {
  PAID: { tone: "ok", label: "Paid" },
  PENDING: { tone: "ink", label: "Waiting" },
  EXPIRED: { tone: "off", label: "Expired" },
  CANCELLED: { tone: "off", label: "Cancelled" },
  FAILED: { tone: "bad", label: "Failed" },
  REFUNDED: { tone: "warn", label: "Refunded" },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = STATUS[status];
  return <Signal tone={s.tone}>{s.label}</Signal>;
}

export const PAYMENT_STATUSES = Object.keys(STATUS) as PaymentStatus[];
export const paymentStatusLabel = (s: PaymentStatus) => STATUS[s].label.replace(/^[^A-Za-z]+/, "");
