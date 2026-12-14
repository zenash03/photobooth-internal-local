import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@snap2snap/database";
import { AvailabilityStrip } from "@/components/charts/AvailabilityStrip";
import { PrintsLeftChart } from "@/components/charts/PrintsLeftChart";
import { NotificationList } from "@/components/notifications";
import { LicenseStatusBadge, OnlineBadge } from "@/components/status";
import { Badge, Card, CardTitle, PageHeader, Table, Td, formatDateTime } from "@/components/ui";
import { orgScope, requireUser } from "@/lib/server/auth";
import { asHealth, onlineStatus } from "@/lib/server/device-status";
import { availability, WINDOW_MS } from "@/lib/server/monitoring/availability";
import { currentIssues, formatDuration } from "@/lib/server/monitoring/rules";
import { listNotifications } from "@/lib/server/notifications";
import { activityStats, startOfTodayWib } from "@/lib/server/stats";
import { ActivityTiles } from "@/components/ActivityTiles";
import { formatIdr } from "@/lib/format";
import { resolvePeriod } from "@/lib/server/payments/periods";
import { paymentTotals } from "@/lib/server/payments/reports";

function gb(bytes: number | bigint | null | undefined): string {
  if (bytes === null || bytes === undefined) return "—";
  return `${(Number(bytes) / 1024 ** 3).toFixed(1)} GB`;
}

function HardwareState({ state }: { state: string | undefined }) {
  if (!state) return <span className="text-zinc-400">Not reported</span>;
  if (state === "connected") return <Badge tone="green">✓ Connected</Badge>;
  if (state === "error") return <Badge tone="red">✕ Error</Badge>;
  if (state === "disconnected") return <Badge tone="red">✕ Disconnected</Badge>;
  return <Badge>{state}</Badge>;
}

export default async function BoothDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const db = getDb();
  const device = await db.device.findFirst({
    where: { id, ...orgScope(user) },
    include: { license: true, organization: { select: { name: true } } },
  });
  if (!device) notFound();

  const now = new Date();
  const from = new Date(now.getTime() - WINDOW_MS);
  const [samples, events, today, paidToday] = await Promise.all([
    db.healthSample.findMany({
      where: { deviceId: device.id, recordedAt: { gte: from } },
      orderBy: { recordedAt: "asc" },
      select: { recordedAt: true, cameraState: true, printerState: true, mediaRemaining: true, diskFreeBytes: true, cpuPercent: true, memoryUsedPct: true },
    }),
    listNotifications(user, { deviceId: device.id, take: 20 }),
    activityStats({ deviceId: device.id }, startOfTodayWib(now)),
    paymentTotals({ deviceId: device.id }, resolvePeriod("today", now)),
  ]);

  const health = asHealth(device.lastHealth);
  const online = onlineStatus(device.lastSeenAt, now) === "online";
  const avail = availability({ now, activatedAt: device.activatedAt, onlineNow: online, samples });
  const printsLeft = samples
    .filter((s) => s.mediaRemaining !== null)
    .map((s) => ({ at: s.recordedAt.toISOString(), value: s.mediaRemaining! }));
  const issues = currentIssues(health);

  return (
    <>
      <PageHeader
        title={device.name}
        description={`${device.organization.name}${device.os ? ` · ${device.os}` : ""}`}
        actions={
          <Link href="/booths" className="text-sm text-zinc-500 hover:text-zinc-900">
            ← All booths
          </Link>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-3 text-sm">
        <OnlineBadge lastSeenAt={device.lastSeenAt} />
        <span className="text-zinc-500">
          Last check-in {formatDateTime(device.lastSeenAt)}
          {device.lastSeenAt && !online ? ` (${formatDuration(now.getTime() - device.lastSeenAt.getTime())} ago)` : ""}
        </span>
        {device.license ? (
          <Link href={`/licenses/${device.license.id}`} className="inline-flex items-center gap-1.5 hover:underline">
            License <LicenseStatusBadge license={device.license} />
          </Link>
        ) : (
          <Badge>No longer bound to a license</Badge>
        )}
        {issues.map((i) => (
          <Badge key={i.label} tone={i.severity === "CRITICAL" ? "red" : "amber"}>
            {i.severity === "CRITICAL" ? "✕" : "▲"} {i.label}
          </Badge>
        ))}
      </div>

      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-sm font-semibold text-zinc-900">Today</h2>
        <span className="flex gap-4 text-sm">
          <Link href={`/payments?booth=${device.id}&period=today`} className="text-zinc-500 hover:text-zinc-900">
            Paid today: <span className="font-medium text-zinc-900">{formatIdr(paidToday.paidAmount)}</span> ({paidToday.paidCount}) →
          </Link>
          <Link href={`/logs?booth=${device.id}`} className="text-zinc-500 hover:text-zinc-900">
            View logs →
          </Link>
        </span>
      </div>
      <div className="mb-6">
        <ActivityTiles stats={today} logsHref={`/logs?booth=${device.id}`} />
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
            <Row label="Prints left">{health?.printer?.mediaRemaining ?? "—"}</Row>
            <Row label="Media">{health?.printer?.mediaFormat ?? "—"}</Row>
            <Row label="Jobs queued">{health?.printer?.jobsQueued ?? "—"}</Row>
            {health?.printer?.errorMessage ? <Row label="Error">{health.printer.errorMessage}</Row> : null}
          </dl>
        </Card>
        <Card>
          <CardTitle>Computer</CardTitle>
          <dl className="space-y-3 text-sm">
            <Row label="Disk free">{gb(health?.disk?.freeBytes)}</Row>
            <Row label="Memory used">
              {health?.memory ? `${gb(health.memory.usedBytes)} of ${gb(health.memory.totalBytes)}` : "—"}
            </Row>
            <Row label="CPU">{health?.cpuPercent != null ? `${Math.round(health.cpuPercent)}%` : "—"}</Row>
            <Row label="Activity">{health?.activity ?? "—"}</Row>
            <Row label="Up for">{health?.uptimeSeconds != null ? formatDuration(health.uptimeSeconds * 1000) : "—"}</Row>
            <Row label="App / agent">
              <span className="font-mono text-xs">
                {device.appVersion ?? "—"} / {health?.agentVersion ?? "—"}
              </span>
            </Row>
          </dl>
        </Card>
      </div>

      <Card className="mt-6">
        <CardTitle>Availability</CardTitle>
        <AvailabilityStrip buckets={avail.buckets} uptimePercent={avail.uptimePercent} />
      </Card>

      <Card className="mt-6">
        <CardTitle>Prints left, last 24 hours</CardTitle>
        <PrintsLeftChart points={printsLeft} from={from.toISOString()} to={now.toISOString()} />
        <details className="mt-4 border-t border-zinc-100 pt-3">
          <summary className="cursor-pointer text-sm font-medium text-zinc-600 hover:text-zinc-900">
            Health history table ({samples.length} samples: every 5 minutes, or when camera/printer state changes)
          </summary>
          <div className="mt-3 max-h-96 overflow-y-auto">
        <Table head={["Time", "Camera", "Printer", "Prints left", "Disk free", "CPU", "Memory"]}>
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
          <CardTitle>Recent events</CardTitle>
        </div>
        <NotificationList items={events} showDevice={false} />
      </Card>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="text-right text-zinc-900">{children}</dd>
    </div>
  );
}
