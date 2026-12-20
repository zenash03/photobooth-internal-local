import "server-only";
import { getPrisma, type PaymentStatus, type Prisma } from "@memori-abadi/database";
import { wibDay, type Period } from "./periods";

export type PaymentTotals = {
  paidAmount: number;
  paidCount: number;
  refundedAmount: number;
  refundedCount: number;
  unpaidCount: number; // expired, cancelled or failed
  pendingCount: number;
};

/** Totals by status for payments created in the period. Revenue = PAID only. */
export async function paymentTotals(where: Prisma.PaymentWhereInput, period: Period): Promise<PaymentTotals> {
  const rows = await getPrisma().payment.groupBy({
    by: ["status"],
    where: { ...where, createdAt: { gte: period.from, lt: period.to } },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const get = (s: PaymentStatus) => rows.find((r) => r.status === s);
  const count = (s: PaymentStatus) => get(s)?._count._all ?? 0;
  return {
    paidAmount: get("PAID")?._sum.amount ?? 0,
    paidCount: count("PAID"),
    refundedAmount: get("REFUNDED")?._sum.amount ?? 0,
    refundedCount: count("REFUNDED"),
    unpaidCount: count("EXPIRED") + count("CANCELLED") + count("FAILED"),
    pendingCount: count("PENDING"),
  };
}

export type DailyRevenue = { day: string; amount: number; count: number };

/** Paid revenue per WIB day; every day of the period is present (a day with no sales is a real 0). */
export async function dailyRevenue(where: Prisma.PaymentWhereInput, period: Period): Promise<DailyRevenue[]> {
  const paid = await getPrisma().payment.findMany({
    where: { ...where, status: "PAID", createdAt: { gte: period.from, lt: period.to } },
    select: { createdAt: true, amount: true },
  });
  const byDay = new Map(period.days.map((d) => [d, { day: d, amount: 0, count: 0 }]));
  for (const p of paid) {
    const row = byDay.get(wibDay(p.createdAt));
    if (row) {
      row.amount += p.amount;
      row.count += 1;
    }
  }
  return [...byDay.values()];
}

export type OwnerSummary = {
  organizationId: string;
  name: string;
  paymentMode: "OWN" | "CENTRAL";
  paidAmount: number;
  paidCount: number;
  refundedAmount: number;
  /** Paid into our central account: what we owe the owner, before Midtrans fees. */
  centralPaidAmount: number;
};

/** Per-owner paid totals for the period (admin view). Central-mode owners are owed their paid total. */
export async function ownerSummaries(where: Prisma.PaymentWhereInput, period: Period): Promise<OwnerSummary[]> {
  const db = getPrisma();
  const rows = await db.payment.groupBy({
    by: ["organizationId", "status", "mode"],
    where: { ...where, status: { in: ["PAID", "REFUNDED"] }, createdAt: { gte: period.from, lt: period.to } },
    _sum: { amount: true },
    _count: { _all: true },
  });
  const orgs = await db.organization.findMany({
    where: { id: { in: [...new Set(rows.map((r) => r.organizationId))] } },
    select: { id: true, name: true, paymentMode: true },
  });
  const out = new Map<string, OwnerSummary>();
  for (const org of orgs) {
    out.set(org.id, { organizationId: org.id, name: org.name, paymentMode: org.paymentMode, paidAmount: 0, paidCount: 0, refundedAmount: 0, centralPaidAmount: 0 });
  }
  for (const r of rows) {
    const s = out.get(r.organizationId);
    if (!s) continue;
    if (r.status === "PAID") {
      s.paidAmount += r._sum.amount ?? 0;
      s.paidCount += r._count._all;
      if (r.mode === "CENTRAL") s.centralPaidAmount += r._sum.amount ?? 0;
    } else s.refundedAmount += r._sum.amount ?? 0;
  }
  return [...out.values()].sort((a, b) => b.paidAmount - a.paidAmount);
}

/** Paid into our central account, per owner: what we owe them (before Midtrans fees). */
export async function centralOwed(where: Prisma.PaymentWhereInput, period: Period): Promise<Map<string, number>> {
  const rows = await getPrisma().payment.groupBy({
    by: ["organizationId"],
    where: { ...where, mode: "CENTRAL", status: "PAID", createdAt: { gte: period.from, lt: period.to } },
    _sum: { amount: true },
  });
  return new Map(rows.map((r) => [r.organizationId, r._sum.amount ?? 0]));
}

export type PhotoboxRevenue = { photoboxId: string; name: string; paidAmount: number; paidCount: number; share: number };

/** Paid revenue per photobox of one tenant in the period, highest first. */
export async function revenueByPhotobox(organizationId: string, period: Period): Promise<PhotoboxRevenue[]> {
  const db = getPrisma();
  const [rows, boxes] = await Promise.all([
    db.payment.groupBy({
      by: ["photoboxId"],
      where: { organizationId, status: "PAID", createdAt: { gte: period.from, lt: period.to } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    db.photobox.findMany({ where: { organizationId }, select: { id: true, name: true } }),
  ]);
  const total = rows.reduce((s, r) => s + (r._sum.amount ?? 0), 0);
  return boxes
    .map((b) => {
      const r = rows.find((x) => x.photoboxId === b.id);
      const paidAmount = r?._sum.amount ?? 0;
      return { photoboxId: b.id, name: b.name, paidAmount, paidCount: r?._count._all ?? 0, share: total ? paidAmount / total : 0 };
    })
    .sort((a, b) => b.paidAmount - a.paidAmount || a.name.localeCompare(b.name));
}
