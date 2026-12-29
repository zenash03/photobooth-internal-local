import type { Metadata } from "next";
import Link from "next/link";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { MoreLink, PhotoboxCard, PhotoboxPortrait, SectionRule, TopFrames } from "@/components/photobox";
import { ButtonLink, Card, CardTitle, EmptyState, Table, Td, formatDateTime } from "@/components/ui";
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
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" });
const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n: number) => WORDS[n] ?? String(n);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** Up to this many booths get a large drawing; more than that become cards. */
const PORTRAITS = 4;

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
    listNotifications(ctx, { take: 30 }).then((l) => l.filter((n) => n.severity !== "INFO").slice(0, 3)),
  ]);

  const activated = boxes.filter((b) => b.status !== "never");
  const running = activated.filter((b) => b.status === "online" && !b.licenseOff).length;
  const asleep = activated.length - running;
  const failed = activity.capturesFailed + activity.printsFailed;

  return (
    <>
      <p className="font-display text-xl font-medium text-muted italic">{dayFmt.format(now)}</p>
      <h1 className="mt-2 max-w-[24ch] text-[2.125rem] leading-[1.12] font-medium tracking-[-0.02em] text-ink sm:text-[2.875rem]">
        {paidToday.paidCount === 0 ? (
          "No paid sessions yet today."
        ) : (
          <>
            <Link href={`${base}/revenue?period=today`} className="decoration-2 underline-offset-[6px] hover:underline">
              {formatIdr(paidToday.paidAmount)}
            </Link>{" "}
            from {num.format(paidToday.paidCount)} paid {paidToday.paidCount === 1 ? "session" : "sessions"} today.
          </>
        )}{" "}
        {activated.length === 0 ? (
          "No booth is activated yet."
        ) : asleep === 0 ? (
          activated.length === 1 ? "Your booth is running." : `All ${inWords(running)} booths are running.`
        ) : (
          <>
            {running === 0 ? "No booth is running, " : `${capital(inWords(running))} ${running === 1 ? "booth is" : "booths are"} running, `}
            <Link href={`${base}/monitoring?show=problems`} className="text-bad underline decoration-2 underline-offset-[6px]">
              {inWords(asleep)} {asleep === 1 ? "is" : "are"} asleep.
            </Link>
          </>
        )}
      </h1>

      {needsLook ? (
        <div className="mt-8 flex flex-wrap items-center gap-4 rounded-card bg-slate px-6 py-5 text-paper" data-testid="setup-look-card">
          <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
            <h2 className="text-xl">Set up how the booth screens look</h2>
            <p className="mt-0.5 text-sm">Colours, fonts, logo and the words guests read on screen. About two minutes.</p>
          </div>
          <ButtonLink href={`${base}/booth-look/setup`}>Set up booth look</ButtonLink>
        </div>
      ) : null}

      <section aria-label="Your photoboxes" className="mt-9">
        {boxes.length === 0 ? (
          <Card>
            <EmptyState title="No photoboxes yet">
              Each photobox needs a license key. Request one on the{" "}
              <Link className="font-medium text-ink underline underline-offset-4 hover:text-brand-600" href={`${base}/licenses`}>Licenses</Link> page, then enter it in the desktop
              app; the booth appears here once it activates.
            </EmptyState>
          </Card>
        ) : boxes.length <= PORTRAITS ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-5 sm:grid-cols-[repeat(auto-fit,minmax(170px,1fr))]">
            {boxes.map((b) => (
              <PhotoboxPortrait key={b.id} box={b} href={`${base}/photoboxes/${b.id}`} />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {boxes.slice(0, 6).map((b) => (
              <PhotoboxCard key={b.id} box={b} href={`${base}/photoboxes/${b.id}`} />
            ))}
          </div>
        )}
      </section>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section>
          <SectionRule title="Today by booth" action={<MoreLink href={`${base}/photoboxes`}>All photoboxes</MoreLink>} />
          {boxes.length ? (
            <div className="max-sm:mx-1">
              <Table head={["Booth", { label: "Prints", align: "right" }, { label: "Paper left", align: "right" }, { label: "Payments", align: "right" }]}>
                {boxes.slice(0, 10).map((b) => (
                  <tr key={b.id}>
                    <Td className="font-medium">
                      <Link href={`${base}/photoboxes/${b.id}`} className="underline-offset-4 hover:underline">{b.name}</Link>
                    </Td>
                    <Td className="num text-right">{num.format(b.printsToday ?? 0)}</Td>
                    <Td className="num text-right">{b.health?.printer?.mediaRemaining ?? "—"}</Td>
                    <Td className="num text-right whitespace-nowrap">{formatIdr(b.paidToday ?? 0)}</Td>
                  </tr>
                ))}
              </Table>
            </div>
          ) : (
            <p className="text-sm text-muted">Prints and payments per booth show here after the first activation.</p>
          )}
          <p className="num mt-4 text-sm text-muted">
            {num.format(printsToday.sheets)} {printsToday.sheets === 1 ? "sheet" : "sheets"} printed today,{" "}
            {failed ? (
              <Link href={`${base}/logs?level=error&range=24h`} className="font-semibold text-bad underline-offset-4 hover:underline">
                {failed} failed {failed === 1 ? "capture or print" : "captures or prints"}
              </Link>
            ) : (
              "no failed captures or prints"
            )}
            .
          </p>
        </section>

        <section>
          <SectionRule title="Needs you" action={<MoreLink href={`${base}/notifications`}>All notifications</MoreLink>} />
          {alerts.length ? (
            <ul className="-mx-2 overflow-x-clip px-2 space-y-6 pt-2">
              {alerts.map((n, i) => (
                <li key={n.id} className={i % 2 ? "relative rotate-[0.5deg] bg-paper px-5 pt-5 pb-4" : "relative -rotate-[0.5deg] bg-paper px-5 pt-5 pb-4"}>
                  <span aria-hidden className={i % 2 ? "tape -top-3 left-[46%] rotate-3" : "tape -top-3 left-[40%] -rotate-3"} />
                  <p className="text-[0.9375rem] leading-snug font-semibold text-ink">
                    {n.title}
                    {n.occurrences > 1 ? <span className="num font-normal text-muted"> ({n.occurrences} times)</span> : null}
                  </p>
                  {n.body ? <p className="mt-1 text-sm text-muted">{n.body}</p> : null}
                  <p className="num mt-1.5 text-xs text-muted">{formatDateTime(n.lastOccurredAt)}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nothing right now. Failed prints, camera problems and silent booths are pinned here.</p>
          )}
        </section>
      </div>

      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card>
          <CardTitle action={<MoreLink href={`${base}/revenue?period=30d`}>Details</MoreLink>}>Revenue, last 30 days</CardTitle>
          <p className="num -mt-2 mb-4 text-sm text-muted">
            {formatIdr(paidMonth.paidAmount)} this month from {num.format(paidMonth.paidCount)} paid sessions
          </p>
          <RevenueChart data={revenue30} />
        </Card>
        <Card>
          <CardTitle>Most used frames, 30 days</CardTitle>
          <TopFrames frames={frames} empty="Frames show up here once the booths print." />
        </Card>
      </div>
    </>
  );
}
