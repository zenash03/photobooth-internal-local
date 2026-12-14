import "server-only";
import { getDb } from "@snap2snap/database";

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
  where: { organizationId?: string; deviceId?: string },
  since: Date,
): Promise<ActivityStats> {
  const db = getDb();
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
