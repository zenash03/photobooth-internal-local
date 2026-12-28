import Link from "next/link";
import { DEVICE_EVENTS } from "@memori-abadi/contracts";
import { getPrisma, type LogLevel, type Prisma } from "@memori-abadi/database";
import { Signal, type SignalTone } from "@/components/photobox";
import { Button, ButtonLink, Card, CardTitle, EmptyState, Table, Td, cx, inputClass } from "@/components/ui";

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

const LEVEL_BADGE: Record<LogLevel, { tone: SignalTone; label: string; bar: string }> = {
  DEBUG: { tone: "off", label: "debug", bar: "border-l-transparent" },
  INFO: { tone: "ink", label: "info", bar: "border-l-transparent" },
  WARN: { tone: "warn", label: "warn", bar: "border-l-warn" },
  ERROR: { tone: "bad", label: "error", bar: "border-l-bad" },
  FATAL: { tone: "bad", label: "fatal", bar: "border-l-bad" },
};

const time = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "Asia/Jakarta",
});

export type LogSearch = { photobox?: string; level?: string; event?: string; q?: string; range?: string; before?: string };

/**
 * Filterable log table for one tenant. `path` is the page's own URL (filters are GET params on it).
 * With `photoboxId` the booth filter is fixed and hidden.
 */
export async function LogsView({
  organizationId,
  tenantBase,
  path,
  photoboxId,
  sp,
}: {
  organizationId: string;
  tenantBase: string;
  path: string;
  photoboxId?: string;
  sp: LogSearch;
}) {
  const level = LEVELS.find((l) => l.value === sp.level) ?? LEVELS[0]!;
  const range = RANGES.find((r) => r.value === sp.range) ?? RANGES[0]!;
  const event = (DEVICE_EVENTS as readonly string[]).includes(sp.event ?? "") ? sp.event : undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  const box = photoboxId ?? (/^[0-9a-f-]{36}$/i.test(sp.photobox ?? "") ? sp.photobox : undefined);
  // Cursor "<at ISO>_<id>": entries strictly older than the last row shown (ties broken by id).
  const [beforeAt, beforeId] = (sp.before ?? "").split("_");
  const before =
    beforeAt && beforeId && !Number.isNaN(Date.parse(beforeAt)) && /^[0-9a-f-]{36}$/i.test(beforeId) ? { at: new Date(beforeAt), id: beforeId } : undefined;
  const now = new Date();

  const db = getPrisma();
  const where: Prisma.DeviceLogWhereInput = {
    organizationId,
    ...(box ? { photoboxId: box } : {}),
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
                { frameName: { contains: q, mode: "insensitive" as const } },
                { sessionId: q },
              ],
            },
          ]
        : []),
    ],
  };

  const [logs, boxes] = await Promise.all([
    db.deviceLog.findMany({
      where,
      include: { photobox: { select: { id: true, name: true } } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: PAGE_SIZE,
    }),
    photoboxId ? Promise.resolve([]) : db.photobox.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const href = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const all = { photobox: photoboxId ? undefined : box, level: sp.level, event, q, range: sp.range, ...extra };
    for (const [k, v] of Object.entries(all)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `${path}?${s}` : path;
  };
  const oldest = logs.at(-1);
  const label = "label mb-1.5 block text-ink";

  return (
    <>
      <Card className="mb-4">
        <form method="get" action={path} className={`grid gap-3 sm:grid-cols-2 lg:items-end ${photoboxId ? "lg:grid-cols-5" : "lg:grid-cols-6"}`}>
          {photoboxId ? null : (
            <label className="block">
              <span className={label}>Photobox</span>
              <select name="photobox" defaultValue={box ?? ""} className={inputClass}>
                <option value="">All photoboxes</option>
                {boxes.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className={label}>Level</span>
            <select name="level" defaultValue={level.value} className={inputClass}>
              {LEVELS.map((l) => (
                <option key={l.value} value={l.value}>
                  {l.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Event</span>
            <select name="event" defaultValue={event ?? ""} className={inputClass}>
              <option value="">Any</option>
              {DEVICE_EVENTS.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Period</span>
            <select name="range" defaultValue={range.value} className={inputClass}>
              {RANGES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={label}>Search</span>
            <input name="q" defaultValue={q ?? ""} placeholder="Message, code, frame, session" className={inputClass} />
          </label>
          <div className="flex gap-2">
            <Button type="submit">Apply</Button>
            <Link href={path} className="inline-flex items-center px-2 text-sm text-muted underline-offset-4 hover:text-ink hover:underline">
              Reset
            </Link>
          </div>
        </form>
      </Card>

      <Card>
        <CardTitle action={<span className="num text-xs text-muted">{logs.length === PAGE_SIZE ? `newest ${PAGE_SIZE}` : `${logs.length} ${logs.length === 1 ? "entry" : "entries"}`} · {range.label.toLowerCase()}</span>}>
          Log entries
        </CardTitle>
        {logs.length === 0 ? (
          <EmptyState title="No log entries">Nothing matches these filters.</EmptyState>
        ) : (
          <Table head={photoboxId ? ["Time", "Level", "Event / code", "Message"] : ["Time", "Photobox", "Level", "Event / code", "Message"]}>
            {logs.map((l) => (
              <tr key={l.id} className="align-top">
                <Td className={cx("border-l-2 font-mono text-xs whitespace-nowrap text-muted", LEVEL_BADGE[l.level].bar)}>{time.format(l.at)}</Td>
                {photoboxId ? null : (
                  <Td className="whitespace-nowrap">
                    <Link href={`${tenantBase}/photoboxes/${l.photobox.id}`} className="underline-offset-4 hover:underline">
                      {l.photobox.name}
                    </Link>
                  </Td>
                )}
                <Td>
                  <Signal tone={LEVEL_BADGE[l.level].tone}>{LEVEL_BADGE[l.level].label}</Signal>
                </Td>
                <Td className="font-mono text-xs">
                  {l.event ? <span className="block text-ink">{l.event}</span> : null}
                  {l.code ? <span className="block text-muted">{l.code}</span> : null}
                  {!l.event && !l.code ? "—" : null}
                </Td>
                <Td className="max-w-xl">
                  <p className="break-words whitespace-pre-wrap text-ink">{l.message}</p>
                  <p className="mt-0.5 font-mono text-[0.6875rem] text-muted">
                    {[l.frameName ? `frame ${l.frameName}` : null, l.quantity ? `${l.quantity} sheet${l.quantity > 1 ? "s" : ""}` : null, l.source, l.sessionId ? `session ${l.sessionId}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {l.context ? (
                    <details className="mt-1">
                      <summary className="label cursor-pointer hover:text-ink">Context</summary>
                      <pre className="mt-1 max-h-60 overflow-auto border border-line bg-cream p-2 font-mono text-xs text-ink/80">{JSON.stringify(l.context, null, 2)}</pre>
                    </details>
                  ) : null}
                </Td>
              </tr>
            ))}
          </Table>
        )}
        {logs.length === PAGE_SIZE && oldest ? (
          <div className="mt-4 border-t border-line pt-4 text-center">
            <ButtonLink href={href({ before: `${oldest.at.toISOString()}_${oldest.id}` })} variant="secondary">
              Older entries
            </ButtonLink>
          </div>
        ) : null}
      </Card>
    </>
  );
}
