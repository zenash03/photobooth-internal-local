import Link from "next/link";
import { getDb, type Prisma } from "@snap2snap/database";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { PAYMENT_STATUSES, PaymentStatusBadge, paymentStatusLabel } from "@/components/payments";
import { Badge, Button, Card, CardTitle, EmptyState, PageHeader, Table, Td, inputClass } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { orgScope, requireUser } from "@/lib/server/auth";
import { paymentFilters, type PaymentSearch } from "@/lib/server/payments/filters";
import { PERIODS } from "@/lib/server/payments/periods";
import { centralOwed, dailyRevenue, ownerSummaries, paymentTotals } from "@/lib/server/payments/reports";

const PAGE_SIZE = 100;
const time = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const num = new Intl.NumberFormat("en-US");

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<PaymentSearch> }) {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const sp = await searchParams;
  const { period, status, scope, rows } = paymentFilters(user, sp);
  const [beforeAt, beforeId] = (sp.before ?? "").split("_");
  const before = beforeAt && beforeId && !Number.isNaN(Date.parse(beforeAt)) ? { at: new Date(beforeAt), id: beforeId } : undefined;
  const pageWhere: Prisma.PaymentWhereInput = before
    ? { ...rows, OR: [{ createdAt: { lt: before.at } }, { createdAt: before.at, id: { lt: before.id } }] }
    : rows;

  const db = getDb();
  const [totals, daily, payments, booths, owners, summaries, owed] = await Promise.all([
    paymentTotals(scope, period),
    dailyRevenue(scope, period),
    db.payment.findMany({
      where: pageWhere,
      include: { device: { select: { id: true, name: true } }, organization: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
    }),
    db.device.findMany({
      where: { ...orgScope(user), ...(isAdmin && sp.owner ? { organizationId: sp.owner } : {}) },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    isAdmin ? db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }) : Promise.resolve([]),
    isAdmin ? ownerSummaries(scope, period) : Promise.resolve([]),
    isAdmin ? Promise.resolve(null) : centralOwed(scope, period),
  ]);

  const params = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { owner: isAdmin ? sp.owner : undefined, booth: sp.booth, status: status?.toLowerCase(), period: period.value, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return p.toString();
  };
  const oldest = payments.at(-1);
  const conversion = totals.paidCount + totals.unpaidCount > 0 ? (totals.paidCount / (totals.paidCount + totals.unpaidCount)) * 100 : null;
  const ownOwed = owed ? [...owed.values()].reduce((a, b) => a + b, 0) : 0;

  const tiles = [
    { label: "Paid revenue", value: formatIdr(totals.paidAmount), note: `${num.format(totals.paidCount)} payments` },
    {
      label: "Average per payment",
      value: totals.paidCount ? formatIdr(Math.round(totals.paidAmount / totals.paidCount)) : "—",
      note: "paid only",
    },
    {
      label: "Not completed",
      value: num.format(totals.unpaidCount),
      note: conversion === null ? "no QR codes shown yet" : `${conversion.toFixed(0)}% of QR codes were paid`,
    },
    {
      label: "Refunded",
      value: formatIdr(totals.refundedAmount),
      note: totals.pendingCount ? `${totals.pendingCount} waiting for payment now` : `${totals.refundedCount} payments`,
    },
  ];

  return (
    <>
      <PageHeader
        title="Payments"
        description={`QRIS payments from the booths through Midtrans. ${period.label}, by the time the QR code was shown (WIB).`}
        actions={
          <a href={`/payments/export?${params({})}`} className="text-sm font-medium text-zinc-700 hover:underline" download>
            Download CSV
          </a>
        }
      />
      <Card className="mb-4">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
          {isAdmin ? (
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-800">Owner</span>
              <select name="owner" defaultValue={sp.owner ?? ""} className={inputClass}>
                <option value="">All owners</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Booth</span>
            <select name="booth" defaultValue={sp.booth ?? ""} className={inputClass}>
              <option value="">All booths</option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Status</span>
            <select name="status" defaultValue={status?.toLowerCase() ?? ""} className={inputClass}>
              <option value="">Any</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s.toLowerCase()}>
                  {paymentStatusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Period</span>
            <select name="period" defaultValue={period.value} className={inputClass}>
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <Button type="submit">Apply</Button>
            <Link href="/payments" className="inline-flex items-center px-2 text-sm text-zinc-500 hover:text-zinc-900">
              Reset
            </Link>
          </div>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label}>
            <p className="text-sm text-zinc-500">{t.label}</p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-zinc-950">{t.value}</p>
            <p className="mt-1 text-xs text-zinc-500">{t.note}</p>
          </Card>
        ))}
      </div>

      {!isAdmin && ownOwed > 0 ? (
        <p className="mt-4 rounded-lg bg-sky-50 px-4 py-3 text-sm text-sky-900">
          {formatIdr(ownOwed)} of this was paid into the central Snap2Snap account and is settled to you by our team (before Midtrans fees).
        </p>
      ) : null}

      {period.days.length > 1 ? (
        <Card className="mt-6">
          <CardTitle>Paid revenue per day</CardTitle>
          <RevenueChart data={daily} />
        </Card>
      ) : null}

      {isAdmin ? (
        <Card className="mt-6">
          <CardTitle>By owner · {period.label}</CardTitle>
          {summaries.length === 0 ? (
            <EmptyState>No paid payments in this period.</EmptyState>
          ) : (
            <Table head={["Owner", "Midtrans account", "Paid", "Payments", "Refunded", "To settle to owner"]}>
              {summaries.map((s) => (
                <tr key={s.organizationId}>
                  <Td>
                    <Link href={`/payments?${params({ owner: s.organizationId })}`} className="font-medium text-zinc-900 hover:underline">
                      {s.name}
                    </Link>
                  </Td>
                  <Td>{s.paymentMode === "OWN" ? <Badge>Own</Badge> : <Badge tone="blue">Central</Badge>}</Td>
                  <Td className="tabular-nums">{formatIdr(s.paidAmount)}</Td>
                  <Td className="tabular-nums">{num.format(s.paidCount)}</Td>
                  <Td className="tabular-nums">{s.refundedAmount ? formatIdr(s.refundedAmount) : "—"}</Td>
                  <Td className="tabular-nums">
                    {s.centralPaidAmount ? formatIdr(s.centralPaidAmount) : "—"}
                  </Td>
                </tr>
              ))}
            </Table>
          )}
          <p className="mt-3 text-xs text-zinc-500">
            “To settle” counts payments that went into our central account, before Midtrans fees. Payments into an owner&apos;s own account
            are already theirs.
          </p>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardTitle>Payments</CardTitle>
        {payments.length === 0 ? (
          <EmptyState>No payments match these filters.</EmptyState>
        ) : (
          <Table head={["Time", ...(isAdmin ? ["Owner"] : []), "Booth", "Amount", "Status", "Order ID", "Paid with"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono text-xs whitespace-nowrap">{time.format(p.createdAt)}</Td>
                {isAdmin ? <Td>{p.organization.name}</Td> : null}
                <Td className="whitespace-nowrap">
                  <Link href={`/booths/${p.device.id}`} className="hover:underline">
                    {p.device.name}
                  </Link>
                </Td>
                <Td className="tabular-nums">{formatIdr(p.amount)}</Td>
                <Td>
                  <PaymentStatusBadge status={p.status} />
                  {p.environment === "SANDBOX" ? <span className="ml-1 text-xs text-amber-700">sandbox</span> : null}
                </Td>
                <Td className="font-mono text-xs">{p.orderId}</Td>
                <Td className="text-xs">
                  {[p.issuer, p.acquirer && p.acquirer !== p.issuer ? `via ${p.acquirer}` : null].filter(Boolean).join(" ") || "QRIS"}
                  {p.description ? <span className="block text-zinc-500">{p.description}</span> : null}
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {payments.length === PAGE_SIZE && oldest ? (
          <div className="mt-4 text-center">
            <Link href={`/payments?${params({ before: `${oldest.createdAt.toISOString()}_${oldest.id}` })}`} className="text-sm font-medium text-zinc-700 hover:underline">
              Older payments →
            </Link>
          </div>
        ) : null}
      </Card>
    </>
  );
}
