import type { Metadata } from "next";
import Link from "next/link";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { NotificationList } from "@/components/notifications";
import { PhotoboxCard, TopFrames } from "@/components/photobox";
import { ButtonLink, Card, CardTitle, EmptyState, PageHeader, Stat } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { listNotifications } from "@/lib/server/notifications";
import { resolvePeriod } from "@/lib/server/payments/periods";
import { dailyRevenue, paymentTotals } from "@/lib/server/payments/reports";
import { photoboxSummaries } from "@/lib/server/photoboxes";
import { activityStats, printTotals, startOfTodayWib, topFrames } from "@/lib/server/stats";
import { canManage, requireTenant } from "@/lib/server/tenant";
import { getPrisma } from "@memori-abadi/database";

export const metadata: Metadata = { title: "Dashboard" };
export const instant = false;

const num = new Intl.NumberFormat("en-US");

export default async function TenantDashboard({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  const org = { organizationId: ctx.tenant.id };
  const base = `/t/${slug}`;
  const now = new Date();
  const today = resolvePeriod("today", now);
  const month = resolvePeriod("month", now);
  const last30 = resolvePeriod("30d", now);

  const needsLook = canManage(ctx.role) && (await getPrisma().boothTheme.count({ where: { organizationId: ctx.tenant.id } })) === 0;
  const [boxes, paidToday, paidMonth, revenue30, activity, printsToday, frames, alerts] = await Promise.all([
    photoboxSummaries(ctx.tenant.id, now),
    paymentTotals(org, today),
    paymentTotals(org, month),
    dailyRevenue(org, last30),
    activityStats(org, startOfTodayWib(now)),
    printTotals(org, startOfTodayWib(now)),
    topFrames(org, last30.from, undefined, 5),
    listNotifications(ctx, { take: 30 }).then((l) => l.filter((n) => n.severity !== "INFO").slice(0, 6)),
  ]);

  const activated = boxes.filter((b) => b.status !== "never");
  const online = activated.filter((b) => b.status === "online").length;
  const withIssues = boxes.filter((b) => b.status === "offline" || b.issues.length || (b.status !== "never" && b.licenseOff)).length;
  const failed = activity.capturesFailed + activity.printsFailed;
  const greeting = ctx.viewer.name?.split(" ")[0];

  return (
    <>
      <PageHeader
        eyebrow={greeting ? `Hello, ${greeting}` : undefined}
        title={ctx.tenant.name}
        description="Today across all your photoboxes. Refreshes every 30 seconds."
        actions={<ButtonLink href={`${base}/monitoring`} variant="secondary">Open live monitoring</ButtonLink>}
      />
      {needsLook ? (
        <Card className="mb-6 flex flex-wrap items-center gap-4 bg-brand-50 ring-brand/20" data-testid="setup-look-card">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">Make the booth yours</h2>
            <p className="text-sm text-muted">Give your photobox screens your colours, fonts, logo and words. It takes about two minutes.</p>
          </div>
          <ButtonLink href={`${base}/booth-look/setup`}>Set up booth look</ButtonLink>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue today" value={formatIdr(paidToday.paidAmount)} note={`${paidToday.paidCount} paid · ${paidToday.pendingCount} waiting`} href={`${base}/revenue?period=today`} />
        <Stat label="Revenue this month" value={formatIdr(paidMonth.paidAmount)} note={`${num.format(paidMonth.paidCount)} paid sessions`} href={`${base}/revenue?period=month`} />
        <Stat
          label="Prints today"
          value={num.format(printsToday.sheets)}
          note={printsToday.failed ? `▲ ${printsToday.failed} print${printsToday.failed > 1 ? "s" : ""} failed` : `${printsToday.jobs} print jobs, none failed`}
          tone={printsToday.failed ? "bad" : undefined}
          href={`${base}/logs?event=print.succeeded&range=24h`}
        />
        <Stat
          label="Photoboxes online"
          value={`${online} / ${activated.length}`}
          note={withIssues ? `▲ ${withIssues} need attention` : activated.length ? "✓ All healthy" : "None activated yet"}
          tone={withIssues ? "bad" : activated.length ? "ok" : undefined}
          href={`${base}/monitoring`}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle action={<Link href={`${base}/revenue?period=30d`} className="text-sm text-muted hover:text-ink">Details →</Link>}>
            Revenue, last 30 days
          </CardTitle>
          <RevenueChart data={revenue30} />
        </Card>
        <Card>
          <CardTitle>Most used frames, 30 days</CardTitle>
          <TopFrames frames={frames} empty="Frames show up here once the booths print." />
        </Card>
      </div>

      <div className="mt-8 mb-3 flex items-baseline justify-between">
        <h2 className="font-display text-lg font-semibold text-ink">Your photoboxes</h2>
        <Link href={`${base}/photoboxes`} className="text-sm text-muted hover:text-ink">All photoboxes →</Link>
      </div>
      {boxes.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {boxes.slice(0, 6).map((b) => (
            <PhotoboxCard key={b.id} box={b} href={`${base}/photoboxes/${b.id}`} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title="No photoboxes yet">
            Each photobox needs a license key. Request one on the{" "}
            <Link className="font-semibold text-brand-600 hover:underline" href={`${base}/licenses`}>Licenses</Link> page, then enter it in the desktop
            app; the booth appears here once it activates.
          </EmptyState>
        </Card>
      )}

      <Card className="mt-8 p-3">
        <div className="px-2 pt-2">
          <CardTitle action={<Link href={`${base}/notifications`} className="text-sm text-muted hover:text-ink">All notifications →</Link>}>
            Recent alerts {failed ? <span className="ml-1 text-sm font-normal text-muted">· {failed} failed captures/prints today</span> : null}
          </CardTitle>
        </div>
        <NotificationList items={alerts} base={base} />
      </Card>
    </>
  );
}
