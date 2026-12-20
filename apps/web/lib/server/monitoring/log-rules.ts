/**
 * Which log entries from the desktop app become notifications. Pure; see log-rules.test.ts.
 * Repeats with the same dedupeKey inside THROTTLE_MS are folded into one notification (with a count).
 */
import type { LogEntry } from "@memori-abadi/contracts";
import type { NotificationDraft } from "./rules";

export const THROTTLE_MS = 10 * 60_000;

export type KeyedDraft = NotificationDraft & { dedupeKey: string };

function detail(entry: Pick<LogEntry, "message" | "code">): string {
  return entry.code ? `${entry.message} (${entry.code})` : entry.message;
}

export function logNotification(boothName: string, entry: Pick<LogEntry, "level" | "event" | "code" | "message">): KeyedDraft | null {
  switch (entry.event) {
    case "print.failed":
      return {
        type: "print.failed",
        severity: "CRITICAL",
        title: `${boothName}: print failed`,
        body: detail(entry),
        dedupeKey: "print.failed",
      };
    case "capture.failed":
      return {
        type: "capture.failed",
        severity: "WARNING",
        title: `${boothName}: photo capture failed`,
        body: detail(entry),
        dedupeKey: "capture.failed",
      };
    case "app.crashed":
      return {
        type: "app.crashed",
        severity: "CRITICAL",
        title: `${boothName}: app crashed`,
        body: detail(entry),
        dedupeKey: "app.crashed",
      };
    default:
      break;
  }
  if (entry.level === "fatal") {
    return {
      type: "app.fatal",
      severity: "CRITICAL",
      title: `${boothName}: fatal app error`,
      body: detail(entry),
      dedupeKey: `fatal:${entry.code ?? entry.message.slice(0, 80)}`,
    };
  }
  if (entry.level === "error") {
    return {
      type: "app.error",
      severity: "WARNING",
      title: `${boothName}: app error`,
      body: detail(entry),
      dedupeKey: `error:${entry.code ?? entry.message.slice(0, 80)}`,
    };
  }
  return null;
}

/** Fold drafts of one batch by dedupeKey, keeping the first draft and counting the rest. */
export function groupDrafts(drafts: KeyedDraft[]): Array<KeyedDraft & { count: number }> {
  const byKey = new Map<string, KeyedDraft & { count: number }>();
  for (const d of drafts) {
    const existing = byKey.get(d.dedupeKey);
    if (existing) existing.count++;
    else byKey.set(d.dedupeKey, { ...d, count: 1 });
  }
  return [...byKey.values()];
}
