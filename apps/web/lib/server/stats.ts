import "server-only";
import { getPrisma } from "@memori-abadi/database";

const WIB_OFFSET_MS = 7 * 3600_000; // Asia/Jakarta, no DST
const DAY_MS = 86400_000;

/** Midnight today in WIB, as a Date. */
export function startOfTodayWib(now = new Date()): Date {
  return new Date(Math.floor((now.getTime() + WIB_OFFSET_MS) / DAY_MS) * DAY_MS - WIB_OFFSET_MS);
}

export type ActivityStats = {
  sessions: number;
  capturesOk: number;
  capturesFailed: number;
  printsOk: number;
  printsFailed: number;
  errors: number;
};

/** Event counts from device logs since `since`, for one organization scope and optionally one booth. */
export async function activityStats(
  where: { organizationId?: string; photoboxId?: string },
  since: Date,
): Promise<ActivityStats> {
  const db = getPrisma();
  const [byEvent, errors] = await Promise.all([
    db.deviceLog.groupBy({
      by: ["event"],
      where: {
        ...where,
        at: { gte: since },
        event: { in: ["session.started", "capture.succeeded", "capture.failed", "print.succeeded", "print.failed"] },
      },
      _count: { _all: true },
    }),
    db.deviceLog.count({ where: { ...where, at: { gte: since }, level: { in: ["ERROR", "FATAL"] } } }),
  ]);
  const n = (event: string) => byEvent.find((r) => r.event === event)?._count._all ?? 0;
  return {
    sessions: n("session.started"),
    capturesOk: n("capture.succeeded"),
    capturesFailed: n("capture.failed"),
    printsOk: n("print.succeeded"),
    printsFailed: n("print.failed"),
    errors,
  };
}

export type PrintTotals = { jobs: number; sheets: number; failed: number };

/** Print jobs and sheets (quantity, default 1) since `since`. */
export async function printTotals(where: { organizationId?: string; photoboxId?: string }, since: Date, until?: Date): Promise<PrintTotals> {
  const at = { gte: since, ...(until ? { lt: until } : {}) };
  const db = getPrisma();
  const [ok, failed] = await Promise.all([
    db.deviceLog.aggregate({ where: { ...where, at, event: "print.succeeded" }, _count: { _all: true }, _sum: { quantity: true } }),
    db.deviceLog.count({ where: { ...where, at, event: "print.failed" } }),
  ]);
  const jobs = ok._count._all;
  // Jobs without a quantity count as one sheet.
  const withQty = await db.deviceLog.count({ where: { ...where, at, event: "print.succeeded", quantity: { not: null } } });
  return { jobs, sheets: (ok._sum.quantity ?? 0) + (jobs - withQty), failed };
}

export type FrameUse = { frame: string; prints: number; sheets: number; share: number };

/** Frames by number of print jobs since `since` (entries without a frame are grouped as "Unknown frame"). */
export async function topFrames(
  where: { organizationId?: string; photoboxId?: string },
  since: Date,
  until?: Date,
  take = 10,
): Promise<FrameUse[]> {
  const rows = await getPrisma().deviceLog.groupBy({
    by: ["frameName"],
    where: { ...where, at: { gte: since, ...(until ? { lt: until } : {}) }, event: "print.succeeded" },
    _count: { _all: true },
    _sum: { quantity: true },
  });
  const total = rows.reduce((s, r) => s + r._count._all, 0);
  return rows
    .map((r) => ({
      frame: r.frameName ?? "Unknown frame",
      prints: r._count._all,
      sheets: r._sum.quantity ?? r._count._all,
      share: total ? r._count._all / total : 0,
    }))
    .sort((a, b) => b.prints - a.prints)
    .slice(0, take);
}

/** Print jobs per WIB day over `days` ("YYYY-MM-DD"), every day present. */
export async function dailyPrints(
  where: { organizationId?: string; photoboxId?: string },
  from: Date,
  to: Date,
  days: string[],
): Promise<Array<{ day: string; amount: number; count: number }>> {
  const rows = await getPrisma().deviceLog.findMany({
    where: { ...where, at: { gte: from, lt: to }, event: "print.succeeded" },
    select: { at: true, quantity: true },
  });
  const byDay = new Map(days.map((d) => [d, { day: d, amount: 0, count: 0 }]));
  for (const r of rows) {
    const day = new Date(r.at.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
    const row = byDay.get(day);
    if (row) {
      row.amount += r.quantity ?? 1;
      row.count += 1;
    }
  }
  return [...byDay.values()];
}
