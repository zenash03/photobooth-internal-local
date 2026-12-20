import type { LogEntry, LogsResponse } from "@memori-abadi/contracts";
import { getPrisma, type Photobox, type LogLevel, type Prisma } from "@memori-abadi/database";
import { groupDrafts, logNotification, THROTTLE_MS, type KeyedDraft } from "./log-rules";
import { createThrottledNotifications } from "./notify";

const LEVEL: Record<LogEntry["level"], LogLevel> = {
  debug: "DEBUG",
  info: "INFO",
  warn: "WARN",
  error: "ERROR",
  fatal: "FATAL",
};

/** Max clock skew accepted from a booth before its timestamp is replaced by the receive time. */
const FUTURE_SKEW_MS = 5 * 60_000;

/**
 * Store a batch of log entries. Entries already stored (same client id) are skipped, and only newly
 * stored entries can raise notifications, so a retried batch never alerts twice.
 */
export async function ingestLogs(device: Photobox, entries: LogEntry[], now = new Date()): Promise<LogsResponse> {
  const db = getPrisma();
  const ids = entries.map((e) => e.id);
  const existing = new Set(
    (
      await db.deviceLog.findMany({
        where: { photoboxId: device.id, clientId: { in: ids } },
        select: { clientId: true },
      })
    ).map((r) => r.clientId),
  );

  // Also drop repeats inside the same batch.
  const seen = new Set<string>();
  const fresh = entries.filter((e) => {
    if (existing.has(e.id) || seen.has(e.id)) return false;
    seen.add(e.id);
    return true;
  });

  if (fresh.length > 0) {
    await db.deviceLog.createMany({
      data: fresh.map((e) => {
        const at = new Date(e.at);
        return {
          photoboxId: device.id,
          organizationId: device.organizationId,
          clientId: e.id,
          at: at.getTime() > now.getTime() + FUTURE_SKEW_MS ? now : at,
          receivedAt: now,
          level: LEVEL[e.level],
          source: e.source ?? null,
          event: e.event ?? null,
          code: e.code ?? null,
          message: e.message,
          sessionId: e.sessionId ?? null,
          frameId: e.frameId ?? null,
          frameName: e.frameName ?? null,
          quantity: e.quantity ?? null,
          ...(e.context ? { context: e.context as Prisma.InputJsonValue } : {}),
        };
      }),
      skipDuplicates: true, // a concurrent retry of the same batch
    });

    const drafts = fresh.map((e) => logNotification(device.name, e)).filter((d): d is KeyedDraft => d !== null);
    await createThrottledNotifications(device, groupDrafts(drafts), THROTTLE_MS, now);
  }

  return { accepted: fresh.length, duplicates: entries.length - fresh.length };
}
