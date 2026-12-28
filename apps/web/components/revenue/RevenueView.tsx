import Link from "next/link";
import { getPrisma, type Prisma } from "@memori-abadi/database";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { PAYMENT_STATUSES, PaymentStatusBadge, paymentStatusLabel } from "@/components/payments";
import { Button, ButtonLink, Card, CardTitle, EmptyState, Stat, Table, Td, buttonClass, inputClass } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { paymentFilters, type PaymentSearch } from "@/lib/server/payments/filters";
import { PERIODS } from "@/lib/server/payments/periods";
import { centralOwed, dailyRevenue, paymentTotals, revenueByPhotobox } from "@/lib/server/payments/reports";

const PAGE_SIZE = 100;
const time = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const num = new Intl.NumberFormat("en-US");
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

/**
 * Revenue for one tenant: totals, per-day chart, per-photobox split and the payment list.
 * `path` is this page's URL; with `photoboxId` the view is fixed to one booth.
 */
export async function RevenueView({
  organizationId,
  tenantBase,
  path,
  photoboxId,
  sp,
}: {
  organizationId: string;
  tenantBase: string;
  path: string;
  photoboxId?: string;
  sp: PaymentSearch;
}) {
  const search = photoboxId ? { ...sp, photobox: photoboxId } : sp;
  const { period, status, scope, rows } = paymentFilters(organizationId, search);
  const [beforeAt, beforeId] = (sp.before ?? "").split("_");
  const before =
    beforeAt && beforeId && !Number.isNaN(Date.parse(beforeAt)) && /^[0-9a-f-]{36}$/i.test(beforeId) ? { at: new Date(beforeAt), id: beforeId } : undefined;
  const pageWhere: Prisma.PaymentWhereInput = before ? { ...rows, OR: [{ createdAt: { lt: before.at } }, { createdAt: before.at, id: { lt: before.id } }] } : rows;

  const db = getPrisma();
  const [totals, daily, payments, boxes, split, owed] = await Promise.all([
    paymentTotals(scope, period),
    dailyRevenue(scope, period),
    db.payment.findMany({
      where: pageWhere,
      include: { photobox: { select: { id: true, name: true } } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
    }),
    photoboxId ? Promise.resolve([]) : db.photobox.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    photoboxId || scope.photoboxId ? Promise.resolve([]) : revenueByPhotobox(organizationId, period),
    centralOwed(scope, period),
  ]);

  const query = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { photobox: photoboxId ? undefined : (scope.photoboxId as string | undefined), status: status?.toLowerCase(), period: period.value, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return p.toString();
  };
  const oldest = payments.at(-1);
  const attempts = totals.paidCount + totals.unpaidCount;
  const owedTotal = [...owed.values()].reduce((a, b) => a + b, 0);
  const label = "label mb-1.5 block text-ink";
  const exportHref = `${tenantBase}/revenue/export?${query({ photobox: photoboxId ?? (scope.photoboxId as string | undefined) })}`;

  return (
    <>
      <Card className="mb-4">
        <form method="get" action={path} className={`grid gap-3 sm:grid-cols-2 lg:items-end ${photoboxId ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
          {photoboxId ? null : (
            <label className="block">
              <span className={label}>Photobox</span>
              <select name="photobox" defaultValue={(scope.photoboxId as string | undefined) ?? ""} className={inputClass}>
                <option value="">All photoboxes</option>
                {boxes.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className={label}>Status</span>
            <select name="status" defaultValue={status?.toLowerCase() ?? ""} className={inputClass}>
              <option value="">Any</option>
              {PAYMENT_STATUSES.map((s) => (
                <option key={s} value={s.toLowerCase()}>
                  {paymentStatusLabel(s)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Period</span>
            <select name="period" defaultValue={period.value} className={inputClass}>
              {PERIODS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">Apply</Button>
            <a href={exportHref} download className={buttonClass("secondary")}>
              Download CSV
            </a>
          </div>
        </form>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Paid revenue" value={formatIdr(totals.paidAmount)} note={`${num.format(totals.paidCount)} paid sessions · ${period.label.toLowerCase()}`} />
        <Stat label="Average per session" value={totals.paidCount ? formatIdr(Math.round(totals.paidAmount / totals.paidCount)) : "—"} note="paid only" />
        <Stat
          label="QR codes not paid"
          value={num.format(totals.unpaidCount)}
          note={attempts ? `${pct.format(totals.paidCount / attempts)} of QR codes were paid` : "no QR codes shown yet"}
        />
        <Stat
          label="Refunded"
          value={formatIdr(totals.refundedAmount)}
          note={totals.pendingCount ? `${totals.pendingCount} waiting for payment now` : `${totals.refundedCount} refunds`}
        />
      </div>

      {owedTotal > 0 ? (
        <p className="mt-4 border border-line border-l-[3px] border-l-accent bg-paper px-4 py-3 text-sm text-ink">
          <span className="num font-medium">{formatIdr(owedTotal)}</span> of this was paid into the central MemoriAbadi Midtrans account. Our team settles it to you
          (amount before Midtrans fees).
        </p>
      ) : null}

      <div className={`mt-6 grid gap-6 ${split.length > 1 ? "xl:grid-cols-3" : ""}`}>
        {period.days.length > 1 ? (
          <Card className={split.length > 1 ? "xl:col-span-2" : undefined}>
            <CardTitle>Paid revenue per day</CardTitle>
            <RevenueChart data={daily} />
          </Card>
        ) : null}
        {split.length > 1 ? (
          <Card className={period.days.length > 1 ? undefined : "xl:col-span-3"}>
            <CardTitle>By photobox</CardTitle>
            <ol className="divide-y divide-line">
              {split.map((s, i) => (
                <li key={s.photoboxId} className="py-2.5 first:pt-0">
                  <div className="flex items-baseline gap-2 text-sm">
                    <span className="num w-6 shrink-0 text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                    <Link
                      href={`${tenantBase}/photoboxes/${s.photoboxId}/revenue?period=${period.value}`}
                      className="min-w-0 flex-1 truncate text-ink underline-offset-4 hover:underline"
                      title={s.name}
                    >
                      {s.name}
                    </Link>
                    <span className="num whitespace-nowrap text-ink">{formatIdr(s.paidAmount)}</span>
                    <span className="num w-9 shrink-0 text-right text-xs text-muted">{pct.format(s.share)}</span>
                  </div>
                  <div className="mt-1.5 ml-8 h-[3px] bg-cream-200" aria-hidden>
                    <div className="h-full bg-ink" style={{ width: `${split[0]!.paidAmount ? (s.paidAmount / split[0]!.paidAmount) * 100 : 0}%` }} />
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-1 flex items-baseline justify-between gap-3 border-t-[3px] border-double border-ink pt-2.5 text-sm">
              <span className="label text-ink">Total paid</span>
              <span className="num font-medium text-ink">{formatIdr(totals.paidAmount)}</span>
            </div>
          </Card>
        ) : null}
      </div>

      <Card className="mt-6">
        <CardTitle action={<span className="num text-xs text-muted">{payments.length === PAGE_SIZE ? `newest ${PAGE_SIZE}` : `${payments.length} shown`}</span>}>Payments</CardTitle>
        {payments.length === 0 ? (
          <EmptyState title="No payments">Nothing matches these filters.</EmptyState>
        ) : (
          <Table head={["Time", ...(photoboxId ? [] : ["Photobox"]), { label: "Amount", align: "right" }, "Status", "Frame / package", "Paid with", "Order ID"]}>
            {payments.map((p) => (
              <tr key={p.id}>
                <Td className="font-mono text-xs whitespace-nowrap text-muted">{time.format(p.createdAt)}</Td>
                {photoboxId ? null : (
                  <Td className="whitespace-nowrap">
                    <Link href={`${tenantBase}/photoboxes/${p.photobox.id}`} className="underline-offset-4 hover:underline">
                      {p.photobox.name}
                    </Link>
                  </Td>
                )}
                <Td className="num text-right whitespace-nowrap">{formatIdr(p.amount)}</Td>
                <Td className="whitespace-nowrap">
                  <PaymentStatusBadge status={p.status} />
                  {p.environment === "SANDBOX" ? <span className="ml-2 font-mono text-[0.6875rem] text-warn-700 uppercase">sandbox</span> : null}
                </Td>
                <Td className="text-xs">
                  {p.frameName ?? "—"}
                  {p.description ? <span className="block text-muted">{p.description}</span> : null}
                </Td>
                <Td className="text-xs">{[p.issuer, p.acquirer && p.acquirer !== p.issuer ? `via ${p.acquirer}` : null].filter(Boolean).join(" ") || "QRIS"}</Td>
                <Td className="font-mono text-xs text-muted">{p.orderId}</Td>
              </tr>
            ))}
          </Table>
        )}
        {payments.length === PAGE_SIZE && oldest ? (
          <div className="mt-4 border-t border-line pt-4 text-center">
            <ButtonLink href={`${path}?${query({ before: `${oldest.createdAt.toISOString()}_${oldest.id}` })}`} variant="secondary">
              Older payments
            </ButtonLink>
          </div>
        ) : null}
      </Card>
    </>
  );
}
