/**
 * Frame schedules and events: what a photobox shows at a given moment.
 *
 * Dates on the website are Indonesian Western time (WIB, UTC+7, no daylight saving):
 * a frame "from 1 Dec until 31 Dec" is live from 1 Dec 00:00 WIB to 1 Jan 00:00 WIB.
 */

export const WIB_OFFSET_MINUTES = 7 * 60;
const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/** "2026-12-01" → the instant 1 Dec 00:00 WIB, or null when it is not a real date. */
export function wibDayStart(day: string): Date | null {
  const m = DATE_RE.exec(day.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const utc = Date.UTC(y, mo - 1, d);
  const back = new Date(utc);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return new Date(utc - WIB_OFFSET_MINUTES * 60_000);
}

/** The WIB calendar day of an instant, "YYYY-MM-DD". */
export function wibDay(at: Date): string {
  return new Date(at.getTime() + WIB_OFFSET_MINUTES * 60_000).toISOString().slice(0, 10);
}

/** "2026-12-24T18:30" (a datetime-local input, WIB) → instant, or null. */
export function wibLocalToDate(value: string): Date | null {
  const m = LOCAL_RE.exec(value.trim());
  if (!m) return null;
  const day = wibDayStart(`${m[1]}-${m[2]}-${m[3]}`);
  const [h, min] = [Number(m[4]), Number(m[5])];
  if (!day || h > 23 || min > 59) return null;
  return new Date(day.getTime() + (h * 60 + min) * 60_000);
}

/** Instant → "YYYY-MM-DDTHH:mm" in WIB, for a datetime-local input. */
export function dateToWibLocal(at: Date): string {
  return new Date(at.getTime() + WIB_OFFSET_MINUTES * 60_000).toISOString().slice(0, 16);
}

export type ScheduleInput = { from: string; until: string };
export type Schedule = { availableFrom: Date | null; availableUntil: Date | null };
export type ScheduleResult = ({ ok: true } & Schedule) | { ok: false; error: string };

/** Two optional "YYYY-MM-DD" fields (both days included) → the stored instants. */
export function parseSchedule(input: ScheduleInput): ScheduleResult {
  const from = input.from.trim();
  const until = input.until.trim();
  const start = from ? wibDayStart(from) : null;
  const lastDay = until ? wibDayStart(until) : null;
  if (from && !start) return { ok: false, error: "The start date is not a valid date." };
  if (until && !lastDay) return { ok: false, error: "The end date is not a valid date." };
  const end = lastDay ? new Date(lastDay.getTime() + DAY_MS) : null;
  if (start && end && end <= start) return { ok: false, error: "The end date must be on or after the start date." };
  return { ok: true, availableFrom: start, availableUntil: end };
}

/** Stored instants → the two date fields (the end shown as the last day included). */
export function scheduleToInput(s: Schedule): ScheduleInput {
  return {
    from: s.availableFrom ? wibDay(s.availableFrom) : "",
    until: s.availableUntil ? wibDay(new Date(s.availableUntil.getTime() - DAY_MS)) : "",
  };
}

export type TimeStatus = "always" | "upcoming" | "live" | "ended";

export function scheduleStatus(s: Schedule, now: Date): TimeStatus {
  if (!s.availableFrom && !s.availableUntil) return "always";
  if (s.availableFrom && now < s.availableFrom) return "upcoming";
  if (s.availableUntil && now >= s.availableUntil) return "ended";
  return "live";
}

export const frameScheduledOn = (s: Schedule, now: Date) => {
  const st = scheduleStatus(s, now);
  return st === "always" || st === "live";
};

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export const MAX_EVENT_NAME_LENGTH = 80;
export const MAX_EVENT_FRAMES = 24;
/** An event can't be longer than this (it is meant for one occasion, not a season: use a frame schedule for that). */
export const MAX_EVENT_DAYS = 31;

export type EventTimes = { startsAt: Date; endsAt: Date };
export type EventForBooth = EventTimes & { id: string; photoboxIds: string[]; createdAt: Date };

export function eventStatus(e: EventTimes, now: Date): Exclude<TimeStatus, "always"> {
  if (now < e.startsAt) return "upcoming";
  if (now >= e.endsAt) return "ended";
  return "live";
}

export const eventIncludes = (e: { photoboxIds: string[] }, photoboxId: string) => e.photoboxIds.length === 0 || e.photoboxIds.includes(photoboxId);

/**
 * The event this photobox is in right now. When events overlap, the one that started last wins
 * (a short party inside a long fair), then the newest.
 */
export function liveEventFor<E extends EventForBooth>(events: E[], photoboxId: string, now: Date): E | null {
  const live = events.filter((e) => eventStatus(e, now) === "live" && eventIncludes(e, photoboxId));
  live.sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime() || b.createdAt.getTime() - a.createdAt.getTime());
  return live[0] ?? null;
}

export type EventTimesResult = ({ ok: true } & EventTimes) | { ok: false; error: string };

export function parseEventTimes(start: string, end: string): EventTimesResult {
  const startsAt = wibLocalToDate(start);
  const endsAt = wibLocalToDate(end);
  if (!startsAt) return { ok: false, error: "Choose when the event starts." };
  if (!endsAt) return { ok: false, error: "Choose when the event ends." };
  if (endsAt <= startsAt) return { ok: false, error: "The event must end after it starts." };
  if (endsAt.getTime() - startsAt.getTime() > MAX_EVENT_DAYS * DAY_MS) {
    return { ok: false, error: `An event can last at most ${MAX_EVENT_DAYS} days. For a whole season, give the frames a schedule instead.` };
  }
  return { ok: true, startsAt, endsAt };
}
