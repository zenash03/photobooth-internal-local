import type { PaymentStatus } from "@memori-abadi/database";
import { Badge } from "@/components/ui";

const STATUS: Record<PaymentStatus, { tone: "green" | "amber" | "zinc" | "red" | "blue"; label: string }> = {
  PAID: { tone: "green", label: "✓ Paid" },
  PENDING: { tone: "blue", label: "Waiting" },
  EXPIRED: { tone: "zinc", label: "Expired" },
  CANCELLED: { tone: "zinc", label: "Cancelled" },
  FAILED: { tone: "red", label: "✕ Failed" },
  REFUNDED: { tone: "amber", label: "↩ Refunded" },
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = STATUS[status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

export const PAYMENT_STATUSES = Object.keys(STATUS) as PaymentStatus[];
export const paymentStatusLabel = (s: PaymentStatus) => STATUS[s].label.replace(/^[^A-Za-z]+/, "");
