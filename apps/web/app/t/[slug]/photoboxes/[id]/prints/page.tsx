import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { RevenueChart } from "@/components/charts/RevenueChart";
import { MoreLink, TopFrames } from "@/components/photobox";
import { Card, CardTitle, EmptyState, Stat, Table, Td, cx } from "@/components/ui";
import { PERIODS, resolvePeriod } from "@/lib/server/payments/periods";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { dailyPrints, printTotals, topFrames } from "@/lib/server/stats";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Prints & frames" };
export const instant = false;

const num = new Intl.NumberFormat("en-US");
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const time = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });

export default async function PhotoboxPrints({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ period?: string }> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const self = `/t/${slug}/photoboxes/${box.id}`;
  const period = resolvePeriod(sp.period ?? "30d");
  const where = { photoboxId: box.id };

  const [totals, daily, frames, failures] = await Promise.all([
    printTotals(where, period.from, period.to),
    dailyPrints(where, period.from, period.to, period.days),
    topFrames(where, period.from, period.to, 20),
    getPrisma().deviceLog.findMany({
      where: { ...where, event: "print.failed", at: { gte: period.from, lt: period.to } },
      orderBy: { at: "desc" },
      take: 10,
      select: { id: true, at: true, code: true, message: true, frameName: true },
    }),
  ]);
  const attempts = totals.jobs + totals.failed;

  return (
    <>
      <nav aria-label="Period" className="mb-5 inline-flex flex-wrap border border-ink bg-paper">
        {PERIODS.map((p) => (
          <Link
            key={p.value}
            href={`${self}/prints?period=${p.value}`}
            aria-current={period.value === p.value ? "page" : undefined}
            className={cx(
              "border-r border-ink px-3.5 py-1.5 text-sm transition-colors last:border-r-0",
              period.value === p.value ? "bg-ink text-paper" : "text-ink hover:bg-cream",
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Sheets printed" value={num.format(totals.sheets)} note={period.label} />
        <Stat label="Print jobs" value={num.format(totals.jobs)} note={totals.jobs ? `${(totals.sheets / totals.jobs).toFixed(1)} sheets per job` : "none yet"} />
        <Stat
          label="Failed prints"
          value={num.format(totals.failed)}
          note={attempts ? (totals.failed ? `${pct.format(totals.failed / attempts)} of print jobs` : "No failures") : "—"}
          tone={totals.failed ? "bad" : attempts ? "ok" : undefined}
          href={`${self}/logs?event=print.failed&range=14d`}
        />
        <Stat label="Frames used" value={num.format(frames.length)} note={frames[0] ? `Top: ${frames[0].frame}` : "—"} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardTitle>Sheets printed per day</CardTitle>
          {period.days.length > 1 ? <RevenueChart data={daily} unit="count" label="Sheets printed per day" /> : <p className="py-10 text-center text-sm text-muted">Pick a period longer than one day to see the daily chart.</p>}
        </Card>
        <Card>
          <CardTitle>Most used frames</CardTitle>
          <TopFrames frames={frames.slice(0, 10)} />
        </Card>
      </div>

      {frames.length ? (
        <Card className="mt-6">
          <CardTitle>All frames · {period.label}</CardTitle>
          <Table head={["No.", "Frame", { label: "Print jobs", align: "right" }, { label: "Sheets", align: "right" }, { label: "Share", align: "right" }]}>
            {frames.map((f, i) => (
              <tr key={f.frame}>
                <Td className="num w-12 text-xs text-muted">{String(i + 1).padStart(2, "0")}</Td>
                <Td>{f.frame}</Td>
                <Td className="num text-right">{num.format(f.prints)}</Td>
                <Td className="num text-right">{num.format(f.sheets)}</Td>
                <Td className="num text-right text-muted">{pct.format(f.share)}</Td>
              </tr>
            ))}
          </Table>
        </Card>
      ) : null}

      <Card className="mt-6">
        <CardTitle action={<MoreLink href={`${self}/logs?event=print.failed&range=14d`}>All in logs</MoreLink>}>
          Latest failed prints
        </CardTitle>
        {failures.length ? (
          <Table head={["Time", "Frame", "Code", "Message"]}>
            {failures.map((f) => (
              <tr key={f.id}>
                <Td className="font-mono text-xs whitespace-nowrap">{time.format(f.at)}</Td>
                <Td>{f.frameName ?? "—"}</Td>
                <Td className="font-mono text-xs">
                  <span className="text-bad">{f.code ?? "—"}</span>
                </Td>
                <Td className="max-w-lg">{f.message}</Td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState title="No failed prints">Nothing failed in this period.</EmptyState>
        )}
      </Card>
    </>
  );
}
