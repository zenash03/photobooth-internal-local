import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { Badge, Card, CardTitle, EmptyState, PageHeader, Stat, Table, Td, timeAgo } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { OFFLINE_AFTER_SECONDS } from "@/lib/server/config";
import { resolvePeriod } from "@/lib/server/payments/periods";
import { ownerSummaries, paymentTotals } from "@/lib/server/payments/reports";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Platform admin" };

/** Auth + uncached Prisma; cannot be an instant segment. */
export const instant = false;

const num = new Intl.NumberFormat("en-US");

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requirePlatformAdmin();
  const q = (await searchParams).q?.trim().slice(0, 80) || undefined;
  const db = getPrisma();
  const now = new Date();
  const onlineSince = new Date(now.getTime() - OFFLINE_AFTER_SECONDS * 1000);
  const in30 = new Date(now.getTime() + 30 * 86400_000);
  const month = resolvePeriod("month", now);

  const [tenants, boxCounts, onlineCounts, licenseCounts, requests, paidToday, paidMonth, summaries, expiring, offLicenses, newLeads] = await Promise.all([
    db.organization.findMany({
      where: q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { slug: { contains: q.toLowerCase() } }] } : {},
      include: { members: { where: { role: "OWNER" }, include: { user: { select: { email: true } } }, take: 1, orderBy: { createdAt: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    db.photobox.groupBy({ by: ["organizationId"], where: { licenseId: { not: null } }, _count: { _all: true } }),
    db.photobox.groupBy({ by: ["organizationId"], where: { licenseId: { not: null }, lastSeenAt: { gte: onlineSince } }, _count: { _all: true } }),
    db.license.groupBy({ by: ["organizationId"], _count: { _all: true } }),
    db.licenseRequest.findMany({ where: { status: "PENDING" }, include: { organization: { select: { name: true, slug: true } } }, orderBy: { createdAt: "asc" } }),
    paymentTotals({}, resolvePeriod("today", now)),
    paymentTotals({}, month),
    ownerSummaries({}, month),
    db.license.count({ where: { enabled: true, type: "EXPIRING", expiresAt: { gt: now, lte: in30 } } }),
    db.license.count({ where: { enabled: false } }),
    db.partnerLead.count({ where: { status: "NEW" } }),
  ]);
  const count = (rows: Array<{ organizationId: string; _count: { _all: number } }>, id: string) => rows.find((r) => r.organizationId === id)?._count._all ?? 0;
  const totalBoxes = boxCounts.reduce((s, r) => s + r._count._all, 0);
  const totalOnline = onlineCounts.reduce((s, r) => s + r._count._all, 0);
  const owed = summaries.reduce((s, r) => s + r.centralPaidAmount, 0);

  return (
    <>
      <PageHeader title="Platform overview" description="Every business on MemoriAbadi Cloud. Open a business to act as staff on its licenses, photoboxes and settings." />
      <div className="grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4 [&>*]:border-0 [&_section]:border-0">
        <Stat label="Open license requests" value={requests.length} note={requests.length ? "Waiting for a key" : "None waiting"} tone={requests.length ? "warn" : "ok"} />
        <Stat label="Photoboxes online" value={`${totalOnline} / ${totalBoxes}`} note={`${tenants.length} businesses`} />
        <Stat label="Revenue today, all businesses" value={formatIdr(paidToday.paidAmount)} note={`${num.format(paidToday.paidCount)} paid sessions`} />
        <Stat label="Revenue this month" value={formatIdr(paidMonth.paidAmount)} note={owed ? `${formatIdr(owed)} via central account, to settle` : "all into own accounts"} />
      </div>
      <p className="mt-3 text-xs text-muted">
        {expiring ? <span className="font-semibold text-warn-700">{expiring} license{expiring > 1 ? "s" : ""} end within 30 days</span> : "No licenses end within 30 days"}
        {", "}
        {offLicenses} turned off
      </p>

      {newLeads ? (
        <p className="mt-5 rounded-md bg-paper px-4 py-3 text-sm ring-1 ring-line ring-inset">
          {newLeads === 1 ? "One person asked" : `${newLeads} people asked`} for an account on the home page.{" "}
          <Link href="/admin/leads" className="font-semibold text-brand-600 underline underline-offset-4">
            See new partners
          </Link>
        </p>
      ) : null}

      <Card className="mt-6">
        <CardTitle>License requests</CardTitle>
        {requests.length ? (
          <Table head={["Business", "For", "Note", "Requested", ""]}>
            {requests.map((r) => (
              <tr key={r.id}>
                <Td className="font-medium">{r.organization.name}</Td>
                <Td>
                  <span className="num">{r.quantity}×</span> {r.photoboxName}
                </Td>
                <Td className="max-w-xs text-muted">{r.note ?? "—"}</Td>
                <Td className="text-xs whitespace-nowrap text-muted">
                  {r.requestedBy}, <span className="num">{timeAgo(r.createdAt)}</span>
                </Td>
                <Td className="text-right">
                  <Link href={`/t/${r.organization.slug}/licenses?request=${r.id}#issue`} className="text-sm font-medium text-brand-600 underline-offset-4 hover:underline">Issue key</Link>
                </Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No open requests">New businesses request keys from their Licenses page.</EmptyState>
        )}
      </Card>

      <Card className="mt-6">
        <CardTitle
          action={
            <form method="get" className="flex gap-2">
              <input name="q" defaultValue={q ?? ""} placeholder="Search businesses" aria-label="Search businesses" className="w-48 bg-paper px-2.5 py-1 num text-xs ring-1 ring-line-strong ring-inset placeholder:text-muted/70 focus:ring-2 focus:ring-ink focus:outline-none" />
            </form>
          }
        >
          Businesses
        </CardTitle>
        {tenants.length ? (
          <Table head={["Business", "Owner", "Midtrans", { label: "Photoboxes", align: "right" }, { label: "Licenses", align: "right" }, { label: "Revenue this month", align: "right" }, "Joined"]}>
            {tenants.map((t) => {
              const boxes = count(boxCounts, t.id);
              const online = count(onlineCounts, t.id);
              const rev = summaries.find((s) => s.organizationId === t.id);
              return (
                <tr key={t.id} className="hover:bg-cream">
                  <Td>
                    <Link href={`/t/${t.slug}`} className="font-medium text-ink underline-offset-4 hover:underline">{t.name}</Link>
                    <div className="num text-xs text-muted">/t/{t.slug}</div>
                  </Td>
                  <Td className="num text-xs text-muted">{t.members[0]?.user.email ?? "—"}</Td>
                  <Td>
                    {t.paymentMode === "CENTRAL" ? <Badge tone="blue">Central</Badge> : t.midtransServerKeyHint ? <Badge tone="green">Own, key set</Badge> : <Badge>Own, no key</Badge>}
                  </Td>
                  <Td className="num text-right">
                    {boxes ? (
                      <>
                        {online}/{boxes} <span className="text-muted">online</span>
                      </>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </Td>
                  <Td className="num text-right">{count(licenseCounts, t.id)}</Td>
                  <Td className="num text-right">{formatIdr(rev?.paidAmount ?? 0)}</Td>
                  <Td className="num text-xs whitespace-nowrap text-muted">{timeAgo(t.createdAt)}</Td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <EmptyState title="No businesses">{q ? "Nothing matches that search." : "Businesses appear here when owners sign up."}</EmptyState>
        )}
      </Card>
    </>
  );
}
