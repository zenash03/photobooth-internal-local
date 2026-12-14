import Link from "next/link";
import { DEVICE_EVENTS } from "@snap2snap/contracts";
import { getDb, type LogLevel, type Prisma } from "@snap2snap/database";
import { Badge, Button, Card, EmptyState, PageHeader, Table, Td, inputClass } from "@/components/ui";
import { orgScope, requireUser } from "@/lib/server/auth";

const PAGE_SIZE = 100;

const LEVELS: Array<{ value: string; label: string; levels: LogLevel[] }> = [
  { value: "info", label: "Info and above", levels: ["INFO", "WARN", "ERROR", "FATAL"] },
  { value: "warn", label: "Warnings and errors", levels: ["WARN", "ERROR", "FATAL"] },
  { value: "error", label: "Errors only", levels: ["ERROR", "FATAL"] },
  { value: "all", label: "Everything (incl. debug)", levels: ["DEBUG", "INFO", "WARN", "ERROR", "FATAL"] },
];

const RANGES: Array<{ value: string; label: string; ms: number }> = [
  { value: "24h", label: "Last 24 hours", ms: 86400_000 },
  { value: "7d", label: "Last 7 days", ms: 7 * 86400_000 },
  { value: "14d", label: "Last 14 days", ms: 14 * 86400_000 },
];

const LEVEL_BADGE: Record<LogLevel, { tone: "zinc" | "blue" | "amber" | "red"; label: string }> = {
  DEBUG: { tone: "zinc", label: "debug" },
  INFO: { tone: "blue", label: "info" },
  WARN: { tone: "amber", label: "▲ warn" },
  ERROR: { tone: "red", label: "✕ error" },
  FATAL: { tone: "red", label: "✕ fatal" },
};

const time = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Jakarta",
});

type Search = { booth?: string; level?: string; event?: string; q?: string; range?: string; before?: string };

export default async function LogsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const level = LEVELS.find((l) => l.value === sp.level) ?? LEVELS[0]!;
  const range = RANGES.find((r) => r.value === sp.range) ?? RANGES[0]!;
  const event = (DEVICE_EVENTS as readonly string[]).includes(sp.event ?? "") ? sp.event : undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  // Cursor "<at ISO>_<id>": entries strictly older than the last row shown (ties broken by id).
  const [beforeAt, beforeId] = (sp.before ?? "").split("_");
  const before = beforeAt && beforeId && !Number.isNaN(Date.parse(beforeAt)) ? { at: new Date(beforeAt), id: beforeId } : undefined;
  const now = new Date();

  const db = getDb();
  const scope = orgScope(user);
  const where: Prisma.DeviceLogWhereInput = {
    ...scope,
    ...(sp.booth ? { deviceId: sp.booth } : {}),
    // An event filter shows that event at any level; otherwise filter by level.
    ...(event ? { event } : { level: { in: level.levels } }),
    at: { gte: new Date(now.getTime() - range.ms) },
    AND: [
      ...(before ? [{ OR: [{ at: { lt: before.at } }, { at: before.at, id: { lt: before.id } }] }] : []),
      ...(q
        ? [
            {
              OR: [
                { message: { contains: q, mode: "insensitive" as const } },
                { code: { contains: q, mode: "insensitive" as const } },
                { sessionId: q },
              ],
            },
          ]
        : []),
    ],
  };

  const [logs, booths] = await Promise.all([
    db.deviceLog.findMany({
      where,
      include: { device: { select: { id: true, name: true } } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
    }),
    db.device.findMany({ where: scope, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const params = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { booth: sp.booth, level: sp.level, event, q, range: sp.range, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    return `/logs?${p.toString()}`;
  };
  const oldest = logs.at(-1);

  return (
    <>
      <PageHeader
        title="Logs"
        description="Log lines and events sent by the booth apps. Kept for 14 days. Times are booth time, in WIB."
      />
      <Card className="mb-4">
        <form method="get" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 lg:items-end">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Booth</span>
            <select name="booth" defaultValue={sp.booth ?? ""} className={inputClass}>
              <option value="">All booths</option>
              {booths.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Level</span>
            <select name="level" defaultValue={level.value} className={inputClass}>
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Event</span>
            <select name="event" defaultValue={event ?? ""} className={inputClass}>
              <option value="">Any</option>
              {DEVICE_EVENTS.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Period</span>
            <select name="range" defaultValue={range.value} className={inputClass}>
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-800">Search</span>
            <input name="q" defaultValue={q ?? ""} placeholder="Message, code or session id" className={inputClass} />
          </label>
          <div className="flex gap-2">
            <Button type="submit">Apply</Button>
            <Link href="/logs" className="inline-flex items-center px-2 text-sm text-zinc-500 hover:text-zinc-900">
              Reset
            </Link>
          </div>
        </form>
      </Card>

      <Card>
        {logs.length === 0 ? (
          <EmptyState>No log entries match these filters.</EmptyState>
        ) : (
          <Table head={["Time", "Booth", "Level", "Event / code", "Message"]}>
            {logs.map((l) => (
              <tr key={l.id} className="align-top">
                <Td className="font-mono text-xs whitespace-nowrap">{time.format(l.at)}</Td>
                <Td className="whitespace-nowrap">
                  <Link href={`/booths/${l.device.id}`} className="hover:underline">
                    {l.device.name}
                  </Link>
                </Td>
                <Td>
                  <Badge tone={LEVEL_BADGE[l.level].tone}>{LEVEL_BADGE[l.level].label}</Badge>
                </Td>
                <Td className="font-mono text-xs">
                  {l.event ? <span className="block text-zinc-900">{l.event}</span> : null}
                  {l.code ? <span className="block text-zinc-500">{l.code}</span> : null}
                  {!l.event && !l.code ? "—" : null}
                </Td>
                <Td className="max-w-xl">
                  <p className="break-words whitespace-pre-wrap text-zinc-900">{l.message}</p>
                  <p className="mt-0.5 text-xs text-zinc-500">
                    {[l.source, l.sessionId ? `session ${l.sessionId}` : null].filter(Boolean).join(" · ")}
                  </p>
                  {l.context ? (
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-900">Details</summary>
                      <pre className="mt-1 max-h-60 overflow-auto rounded bg-zinc-50 p-2 text-xs text-zinc-700">
                        {JSON.stringify(l.context, null, 2)}
                      </pre>
                    </details>
                  ) : null}
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {logs.length === PAGE_SIZE && oldest ? (
          <div className="mt-4 text-center">
            <Link href={params({ before: `${oldest.at.toISOString()}_${oldest.id}` })} className="text-sm font-medium text-zinc-700 hover:underline">
              Older entries →
            </Link>
          </div>
        ) : null}
      </Card>
    </>
  );
}
