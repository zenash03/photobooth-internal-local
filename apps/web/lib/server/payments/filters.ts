import "server-only";
import type { PaymentStatus, Prisma } from "@snap2snap/database";
import { orgScope, type CurrentUser } from "@/lib/server/auth";
import { resolvePeriod, type Period } from "./periods";

export type PaymentSearch = { owner?: string; booth?: string; status?: string; period?: string; before?: string };

const STATUSES: PaymentStatus[] = ["PENDING", "PAID", "EXPIRED", "CANCELLED", "FAILED", "REFUNDED"];

/** Shared by the payments page and the CSV export, so both show exactly the same rows. */
export function paymentFilters(user: CurrentUser, sp: PaymentSearch, now = new Date()) {
  const period: Period = resolvePeriod(sp.period, now);
  const status = STATUSES.find((s) => s === sp.status?.toUpperCase());
  const scope: Prisma.PaymentWhereInput = {
    ...orgScope(user),
    ...(user.role === "ADMIN" && sp.owner ? { organizationId: sp.owner } : {}),
    ...(sp.booth ? { deviceId: sp.booth } : {}),
  };
  const rows: Prisma.PaymentWhereInput = {
    ...scope,
    ...(status ? { status } : {}),
    createdAt: { gte: period.from, lt: period.to },
  };
  return { period, status, scope, rows };
}
