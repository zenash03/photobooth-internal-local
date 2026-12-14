import Link from "next/link";
import { getDb } from "@snap2snap/database";
import { NotificationList } from "@/components/notifications";
import { Card, CardTitle, PageHeader } from "@/components/ui";
import { orgScope, requireUser } from "@/lib/server/auth";
import { OFFLINE_AFTER_SECONDS } from "@/lib/server/config";
import { listNotifications } from "@/lib/server/notifications";
import { activityStats, startOfTodayWib } from "@/lib/server/stats";
import { ActivityTiles } from "@/components/ActivityTiles";
import { formatIdr } from "@/lib/format";
import { resolvePeriod } from "@/lib/server/payments/periods";
import { paymentTotals } from "@/lib/server/payments/reports";

export default async function DashboardPage() {
  const user = await requireUser();
  const scope = orgScope(user);
  const db = getDb();
  const now = new Date();
  const onlineSince = new Date(now.getTime() - OFFLINE_AFTER_SECONDS * 1000);
  const in30Days = new Date(now.getTime() + 30 * 86400_000);

  const [booths, online, activeLicenses, offLicenses, expiringSoon, owners] = await Promise.all([
    db.device.count({ where: { ...scope, licenseId: { not: null } } }),
    db.device.count({ where: { ...scope, licenseId: { not: null }, lastSeenAt: { gte: onlineSince } } }),
    db.license.count({
      where: { ...scope, enabled: true, OR: [{ type: "LIFETIME" }, { expiresAt: { gt: now } }] },
    }),
    db.license.count({ where: { ...scope, enabled: false } }),
    db.license.count({ where: { ...scope, enabled: true, type: "EXPIRING", expiresAt: { gt: now, lte: in30Days } } }),
    user.role === "ADMIN" ? db.organization.count() : Promise.resolve(null),
  ]);
  const [today, paidToday, paidMonth] = await Promise.all([
    activityStats(scope, startOfTodayWib(now)),
    paymentTotals(scope, resolvePeriod("today", now)),
    paymentTotals(scope, resolvePeriod("month", now)),
  ]);
  const alerts = (await listNotifications(user, { take: 30 })).filter((n) => n.severity !== "INFO").slice(0, 8);

  const stats: Array<{ label: string; value: number | string; href: string; note?: string }> = [
    { label: "Booths online", value: online, href: "/booths", note: `of ${booths} activated` },
    { label: "Booths offline", value: booths - online, href: "/booths" },
    { label: "Active licenses", value: activeLicenses, href: "/licenses" },
    { label: "Expiring in 30 days", value: expiringSoon, href: "/licenses" },
    { label: "Licenses turned off", value: offLicenses, href: "/licenses" },
  ];
  stats.unshift(
    { label: "Paid today", value: formatIdr(paidToday.paidAmount), href: "/payments?period=today", note: `${paidToday.paidCount} payments` },
    { label: "Paid this month", value: formatIdr(paidMonth.paidAmount), href: "/payments?period=month", note: `${paidMonth.paidCount} payments` },
  );
  if (owners !== null) stats.push({ label: "Owners", value: owners, href: "/owners" });

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name}`}
        description={user.role === "ADMIN" ? "Overview of all owners and booths." : `Overview for ${user.organizationName ?? "your business"}.`}
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href}>
            <Card className="transition-shadow hover:shadow-md">
              <p className="text-sm text-zinc-500">{s.label}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-zinc-950">{s.value}</p>
              {s.note ? <p className="mt-1 text-xs text-zinc-500">{s.note}</p> : null}
            </Card>
          </Link>
        ))}
      </div>
      <h2 className="mt-8 mb-2 text-sm font-semibold text-zinc-900">Today, all booths</h2>
      <ActivityTiles stats={today} logsHref="/logs?range=24h" />
      <Card className="mt-6 p-3">
        <div className="flex items-baseline justify-between px-2 pt-2">
          <CardTitle>Recent alerts</CardTitle>
          <Link href="/notifications" className="text-sm text-zinc-500 hover:text-zinc-900">
            All notifications →
          </Link>
        </div>
        <NotificationList items={alerts} />
      </Card>
    </>
  );
}
