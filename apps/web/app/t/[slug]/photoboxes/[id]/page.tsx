import type { Metadata } from "next";
import Link from "next/link";
import { ActivityTiles } from "@/components/ActivityTiles";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { NotificationList } from "@/components/notifications";
import { HardwareState, PaperBar, TopFrames } from "@/components/photobox";
import { Card, CardTitle, Stat } from "@/components/ui";
import { PhotoboxDetailsForm } from "@/features/photoboxes/PhotoboxDetailsForm";
import { PhotoboxPricingForm } from "@/features/photoboxes/PhotoboxPricingForm";
import { getPhotoboxPricing } from "@/lib/server/pricing/service";
import { formatIdr } from "@/lib/format";
import { asHealth } from "@/lib/server/device-status";
import { currentIssues } from "@/lib/server/monitoring/rules";
import { listNotifications } from "@/lib/server/notifications";
import { resolvePeriod } from "@/lib/server/payments/periods";
import { dailyRevenue, paymentTotals } from "@/lib/server/payments/reports";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { activityStats, printTotals, startOfTodayWib, topFrames } from "@/lib/server/stats";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Photobox" };
export const instant = false;

const num = new Intl.NumberFormat("en-US");

export default async function PhotoboxOverview({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const base = `/t/${slug}`;
  const self = `${base}/photoboxes/${box.id}`;
  const where = { photoboxId: box.id };
  const now = new Date();
  const todayStart = startOfTodayWib(now);
  const last30 = resolvePeriod("30d", now);

  const [paidToday, paidMonth, revenue30, activity, printsToday, frames, events, pricing] = await Promise.all([
    paymentTotals(where, resolvePeriod("today", now)),
    paymentTotals(where, resolvePeriod("month", now)),
    dailyRevenue(where, last30),
    activityStats(where, todayStart),
    printTotals(where, todayStart),
    topFrames(where, last30.from, undefined, 5),
    listNotifications(ctx, { photoboxId: box.id, take: 6 }),
    getPhotoboxPricing(ctx.tenant.id, box.id),
  ]);
  const health = asHealth(box.lastHealth);
  const issues = currentIssues(health);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue today" value={formatIdr(paidToday.paidAmount)} note={`${paidToday.paidCount} paid sessions`} href={`${self}/revenue?period=today`} />
        <Stat label="Revenue this month" value={formatIdr(paidMonth.paidAmount)} note={`${num.format(paidMonth.paidCount)} paid sessions`} href={`${self}/revenue?period=month`} />
        <Stat
          label="Prints today"
          value={num.format(printsToday.sheets)}
          note={printsToday.failed ? `▲ ${printsToday.failed} failed` : `${printsToday.jobs} print jobs`}
          tone={printsToday.failed ? "bad" : undefined}
          href={`${self}/prints`}
        />
        <Stat
          label="Right now"
          value={issues.length ? `${issues.length} issue${issues.length > 1 ? "s" : ""}` : "Healthy"}
          note={issues.length ? `▲ ${issues.map((i) => i.label).join(", ")}` : "✓ Camera and printer OK"}
          tone={issues.length ? "bad" : "ok"}
          href={`${self}/monitoring`}
        />
      </div>

      <h2 className="mt-8 mb-3 font-display text-lg font-semibold text-ink">Today</h2>
      <ActivityTiles stats={activity} logsHref={`${self}/logs?range=24h`} />

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle action={<Link href={`${self}/revenue?period=30d`} className="text-sm text-muted hover:text-ink">Details →</Link>}>
            Revenue, last 30 days
          </CardTitle>
          <RevenueChart data={revenue30} />
        </Card>
        <Card>
          <CardTitle action={<Link href={`${self}/prints`} className="text-sm text-muted hover:text-ink">All →</Link>}>
            Top frames, 30 days
          </CardTitle>
          <TopFrames frames={frames} empty="No prints from this photobox yet." />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardTitle action={<Link href={`${self}/monitoring`} className="text-sm text-muted hover:text-ink">Monitoring →</Link>}>
            Hardware
          </CardTitle>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Camera</dt>
              <dd><HardwareState state={health?.camera?.state} /></dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Printer</dt>
              <dd><HardwareState state={health?.printer?.state} /></dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-muted">Hardware agent</dt>
              <dd>
                {health?.agentConnected === true ? (
                  <HardwareState state="connected" />
                ) : health?.agentConnected === false ? (
                  <HardwareState state="disconnected" />
                ) : (
                  <HardwareState state={undefined} />
                )}
              </dd>
            </div>
            <div>
              <dt className="mb-1 text-muted">Paper</dt>
              <dd><PaperBar remaining={health?.printer?.mediaRemaining} /></dd>
            </div>
          </dl>
        </Card>
        <Card className="p-3 xl:col-span-2">
          <div className="px-2 pt-2">
            <CardTitle>Recent events</CardTitle>
          </div>
          <NotificationList items={events} base={base} showPhotobox={false} />
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle>Pricing</CardTitle>
        {canManage(ctx.role) ? (
          <PhotoboxPricingForm
            slug={slug}
            id={box.id}
            capturePrice={pricing?.capturePrice ?? null}
            printPrice={pricing?.printPrice ?? null}
          />
        ) : (
          <dl className="grid gap-4 md:grid-cols-2">
            <div>
              <dt className="text-sm text-muted">Capture fee</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">{pricing ? formatIdr(pricing.capturePrice) : "Not configured"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Print fee per copy</dt>
              <dd className="mt-1 text-lg font-semibold text-ink">{pricing ? formatIdr(pricing.printPrice) : "Not configured"}</dd>
            </div>
            <p className="text-sm text-muted md:col-span-2">Currency: IDR. Total = capture fee + (print fee × copies).</p>
          </dl>
        )}
      </Card>

      {canManage(ctx.role) ? (
        <Card className="mt-6">
          <CardTitle>Details</CardTitle>
          <PhotoboxDetailsForm slug={slug} id={box.id} name={box.name} location={box.location} />
        </Card>
      ) : null}
    </>
  );
}
