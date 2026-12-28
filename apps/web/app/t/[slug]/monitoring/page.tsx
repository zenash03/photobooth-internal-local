import type { Metadata } from "next";
import Link from "next/link";
import { PhotoboxCard, Signal } from "@/components/photobox";
import { Card, EmptyState, PageHeader, cx } from "@/components/ui";
import { photoboxSummaries } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Monitoring" };
export const instant = false;

const FILTERS = [
  { value: "all", label: "All" },
  { value: "problems", label: "Needs attention" },
  { value: "offline", label: "Offline" },
] as const;

export default async function MonitoringPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ show?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}`;
  const all = await photoboxSummaries(ctx.tenant.id);
  const show = FILTERS.some((f) => f.value === sp.show) ? sp.show! : "all";
  const problem = (b: (typeof all)[number]) => b.status === "offline" || b.issues.length > 0 || (b.status !== "never" && b.licenseOff);
  const boxes = all.filter((b) => (show === "problems" ? problem(b) : show === "offline" ? b.status === "offline" : true));
  const counts = {
    online: all.filter((b) => b.status === "online").length,
    offline: all.filter((b) => b.status === "offline").length,
    problems: all.filter(problem).length,
  };

  return (
    <>
      <PageHeader
        eyebrow="Monitoring · refreshes every 30 s"
        title="Live monitoring"
        description="Camera, printer, paper and connection for every photobox. A booth that stops checking in for 3 minutes turns offline and sends a notification."
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <nav aria-label="Filter photoboxes" className="inline-flex border border-ink bg-paper">
          {FILTERS.map((f) => {
            const n = f.value === "problems" ? counts.problems : f.value === "offline" ? counts.offline : all.length;
            return (
              <Link
                key={f.value}
                href={f.value === "all" ? `${base}/monitoring` : `${base}/monitoring?show=${f.value}`}
                aria-current={show === f.value ? "page" : undefined}
                className={cx(
                  "flex items-center gap-2 border-r border-ink px-3.5 py-1.5 text-sm transition-colors last:border-r-0",
                  show === f.value ? "bg-ink text-paper" : "text-ink hover:bg-cream",
                )}
              >
                {f.label}
                <span className={cx("num text-xs", show === f.value ? "text-paper/70" : "text-muted")}>{n}</span>
              </Link>
            );
          })}
        </nav>
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <div className="flex items-center gap-2">
            <dt><Signal tone="ok">Online</Signal></dt>
            <dd className="num text-sm text-ink">{counts.online}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt><Signal tone={counts.offline ? "bad" : "off"}>Offline</Signal></dt>
            <dd className={cx("num text-sm", counts.offline ? "font-semibold text-bad" : "text-ink")}>{counts.offline}</dd>
          </div>
          <div className="flex items-center gap-2">
            <dt className="label">Total</dt>
            <dd className="num text-sm text-ink">{all.length}</dd>
          </div>
        </dl>
      </div>
      {boxes.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {boxes.map((b) => (
            <PhotoboxCard key={b.id} box={b} href={`${base}/photoboxes/${b.id}/monitoring`} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title={all.length ? "Nothing in this filter" : "No photoboxes yet"}>
            {all.length ? "No photobox matches this filter right now." : "Photoboxes appear here once the desktop app activates with one of your license keys."}
          </EmptyState>
        </Card>
      )}
    </>
  );
}
