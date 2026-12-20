import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getPrisma } from "@memori-abadi/database";
import { AvailabilityStrip } from "@/components/charts/AvailabilityStrip";
import { PrintsLeftChart } from "@/components/charts/PrintsLeftChart";
import { NotificationList } from "@/components/notifications";
import { HardwareState, PaperBar } from "@/components/photobox";
import { Badge, Card, CardTitle, Table, Td, formatDateTime } from "@/components/ui";
import { asHealth, onlineStatus } from "@/lib/server/device-status";
import { availability, WINDOW_MS } from "@/lib/server/monitoring/availability";
import { currentIssues, formatDuration } from "@/lib/server/monitoring/rules";
import { listNotifications } from "@/lib/server/notifications";
import { requirePhotobox } from "@/lib/server/photoboxes";
import { requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Photobox monitoring" };
/** Auth via requireTenant → connection(); page cannot be an instant segment. */
export const instant = false;

function gb(bytes: number | bigint | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  return `${(Number(bytes) / 1024 ** 3).toFixed(1)} GB`;
}

export default async function PhotoboxMonitoring({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  const box = await requirePhotobox(ctx.tenant.id, id);
  const now = new Date();
  const from = new Date(now.getTime() - WINDOW_MS);
  const [samples, events] = await Promise.all([
    getPrisma().healthSample.findMany({
      where: { photoboxId: box.id, recordedAt: { gte: from } },
      orderBy: { recordedAt: "asc" },
      select: { recordedAt: true, cameraState: true, printerState: true, mediaRemaining: true, diskFreeBytes: true, cpuPercent: true, memoryUsedPct: true },
    }),
    listNotifications(ctx, { photoboxId: box.id, take: 20 }),
  ]);

  const health = asHealth(box.lastHealth);
  const online = onlineStatus(box.lastSeenAt, now) === "online";
  const avail = availability({ now, activatedAt: box.activatedAt, onlineNow: online, samples });
  const printsLeft = samples.filter((s) => s.mediaRemaining !== null).map((s) => ({ at: s.recordedAt.toISOString(), value: s.mediaRemaining! }));
  const issues = online ? currentIssues(health) : [];

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted">
          Last check-in {formatDateTime(box.lastSeenAt)}
          {box.lastSeenAt && !online ? ` (${formatDuration(now.getTime() - box.lastSeenAt.getTime())} ago)` : ""}
        </span>
        {issues.map((i) => (
          <Badge key={i.label} tone={i.severity === "CRITICAL" ? "red" : "amber"}>
            {i.severity === "CRITICAL" ? "✕" : "▲"} {i.label}
          </Badge>
        ))}
        {online && !issues.length ? <Badge tone="green">✓ No issues</Badge> : null}
        {!online && box.lastSeenAt ? <Badge tone="red">✕ Offline: values below are from the last check-in</Badge> : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardTitle>Camera</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row label="Status"><HardwareState state={health?.camera?.state} /></Row>
            <Row label="Model">{health?.camera?.model ?? "—"}</Row>
            {health?.camera?.errorMessage ? <Row label="Error">{health.camera.errorMessage}</Row> : null}
          </dl>
        </Card>
        <Card>
          <CardTitle>Printer</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row label="Status"><HardwareState state={health?.printer?.state} /></Row>
            <Row label="Model">{health?.printer?.model ?? "—"}</Row>
            <div>
              <dt className="mb-1 text-muted">Paper</dt>
              <dd><PaperBar remaining={health?.printer?.mediaRemaining} /></dd>
            </div>
            <Row label="Media">{health?.printer?.mediaFormat ?? "—"}</Row>
            <Row label="Jobs queued">{health?.printer?.jobsQueued ?? "—"}</Row>
            {health?.printer?.errorMessage ? <Row label="Error">{health.printer.errorMessage}</Row> : null}
          </dl>
        </Card>
        <Card>
          <CardTitle>Computer</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row label="Disk free">{gb(health?.disk?.freeBytes)}</Row>
            <Row label="Memory used">{health?.memory ? `${gb(health.memory.usedBytes)} of ${gb(health.memory.totalBytes)}` : "—"}</Row>
            <Row label="CPU">{health?.cpuPercent != null ? `${Math.round(health.cpuPercent)}%` : "—"}</Row>
            <Row label="Activity">{health?.activity ?? "—"}</Row>
            <Row label="Up for">{health?.uptimeSeconds != null ? formatDuration(health.uptimeSeconds * 1000) : "—"}</Row>
            <Row label="App / agent">
              <span className="font-mono text-xs">
                {box.appVersion ?? "—"} / {health?.agentVersion ?? "—"}
              </span>
            </Row>
          </dl>
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle>Availability, last 24 hours</CardTitle>
        <AvailabilityStrip buckets={avail.buckets} uptimePercent={avail.uptimePercent} />
      </Card>

      <Card className="mt-6">
        <CardTitle>Paper left, last 24 hours</CardTitle>
        <PrintsLeftChart points={printsLeft} from={from.toISOString()} to={now.toISOString()} />
        <details className="mt-4 border-t border-line pt-3">
          <summary className="cursor-pointer text-sm font-medium text-muted hover:text-ink">
            Health history ({samples.length} samples: every 5 minutes, or when camera/printer state changes)
          </summary>
          <div className="mt-3 max-h-96 overflow-y-auto">
            <Table head={["Time", "Camera", "Printer", "Paper", "Disk free", "CPU", "Memory"]}>
              {samples
                .slice()
                .reverse()
                .map((s) => (
                  <tr key={s.recordedAt.toISOString()}>
                    <Td className="whitespace-nowrap">{formatDateTime(s.recordedAt)}</Td>
                    <Td>{s.cameraState ?? "—"}</Td>
                    <Td>{s.printerState ?? "—"}</Td>
                    <Td>{s.mediaRemaining ?? "—"}</Td>
                    <Td>{gb(s.diskFreeBytes)}</Td>
                    <Td>{s.cpuPercent != null ? `${Math.round(s.cpuPercent)}%` : "—"}</Td>
                    <Td>{s.memoryUsedPct != null ? `${Math.round(s.memoryUsedPct)}%` : "—"}</Td>
                  </tr>
                ))}
            </Table>
          </div>
        </details>
      </Card>

      <Card className="mt-6 p-3">
        <div className="px-2 pt-2">
          <CardTitle>Events</CardTitle>
        </div>
        <NotificationList items={events} base={`/t/${slug}`} showPhotobox={false} />
      </Card>
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="text-right text-ink">{children}</dd>
    </div>
  );
}
