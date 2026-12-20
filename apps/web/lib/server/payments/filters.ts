import "server-only";
import type { PaymentStatus, Prisma } from "@memori-abadi/database";
import { resolvePeriod, type Period } from "./periods";

export type PaymentSearch = { photobox?: string; status?: string; period?: string; before?: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES: PaymentStatus[] = ["PENDING", "PAID", "EXPIRED", "CANCELLED", "FAILED", "REFUNDED"];

/** Shared by the payments page and the CSV export, so both show exactly the same rows. */
export function paymentFilters(organizationId: string | undefined, sp: PaymentSearch, now = new Date()) {
  const period: Period = resolvePeriod(sp.period, now);
  const status = STATUSES.find((s) => s === sp.status?.toUpperCase());
  const scope: Prisma.PaymentWhereInput = {
    ...(organizationId ? { organizationId } : {}),
    ...(sp.photobox && UUID_RE.test(sp.photobox) ? { photoboxId: sp.photobox } : {}),
  };
  const rows: Prisma.PaymentWhereInput = {
    ...scope,
    ...(status ? { status } : {}),
    createdAt: { gte: period.from, lt: period.to },
  };
  return { period, status, scope, rows };
}
