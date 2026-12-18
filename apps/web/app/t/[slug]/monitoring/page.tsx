import type { Metadata } from "next";
import Link from "next/link";
import { PhotoboxCard } from "@/components/photobox";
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
        title="Live monitoring"
        description="Camera, printer, paper and connection for every photobox. A booth that stops checking in for 3 minutes turns offline and sends a notification."
      />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filter photoboxes" className="inline-flex rounded-full bg-white p-1 ring-1 ring-line">
          {FILTERS.map((f) => (
            <Link
              key={f.value}
              href={f.value === "all" ? `${base}/monitoring` : `${base}/monitoring?show=${f.value}`}
              aria-current={show === f.value ? "page" : undefined}
              className={cx(
                "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                show === f.value ? "bg-ink text-white" : "text-muted hover:text-ink",
              )}
            >
              {f.label}
              {f.value === "problems" && counts.problems ? ` (${counts.problems})` : f.value === "offline" && counts.offline ? ` (${counts.offline})` : ""}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted">
          <span className="font-semibold text-ok">● {counts.online} online</span>
          {" · "}
          <span className={counts.offline ? "font-semibold text-bad" : undefined}>● {counts.offline} offline</span>
          {" · "}
          {all.length} total
        </p>
      </div>
      {boxes.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {boxes.map((b) => (
            <PhotoboxCard key={b.id} box={b} href={`${base}/photoboxes/${b.id}/monitoring`} />
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState title={all.length ? "Nothing here" : "No photoboxes yet"}>
            {all.length ? "No photobox matches this filter. Good news." : "Photoboxes appear here once the desktop app activates with one of your license keys."}
          </EmptyState>
        </Card>
      )}
    </>
  );
}
