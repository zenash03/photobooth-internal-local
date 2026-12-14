/** Reporting periods, in WIB (Asia/Jakarta, UTC+7, no DST). Pure, so it can be unit tested. */

const WIB_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86400_000;

export const PERIODS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "lastmonth", label: "Last month" },
] as const;
export type PeriodValue = (typeof PERIODS)[number]["value"];

export type Period = { value: PeriodValue; label: string; from: Date; to: Date; days: string[] };

/** "YYYY-MM-DD" of the WIB calendar day that contains `d`. */
export function wibDay(d: Date): string {
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

function wibMidnight(day: string): Date {
  return new Date(Date.parse(`${day}T00:00:00Z`) - WIB_OFFSET_MS);
}

/** Half-open [from, to) range plus the list of WIB days it covers. */
export function resolvePeriod(value: string | undefined, now = new Date()): Period {
  const p = PERIODS.find((x) => x.value === value) ?? PERIODS[2];
  const today = wibDay(now);
  const tomorrow = wibMidnight(today).getTime() + DAY_MS;
  const [y, m] = today.split("-").map(Number) as [number, number];
  let from: Date;
  let to = new Date(tomorrow);
  switch (p.value) {
    case "today":
      from = wibMidnight(today);
      break;
    case "7d":
      from = new Date(tomorrow - 7 * DAY_MS);
      break;
    case "30d":
      from = new Date(tomorrow - 30 * DAY_MS);
      break;
    case "month":
      from = wibMidnight(`${y}-${String(m).padStart(2, "0")}-01`);
      break;
    case "lastmonth": {
      const py = m === 1 ? y - 1 : y;
      const pm = m === 1 ? 12 : m - 1;
      from = wibMidnight(`${py}-${String(pm).padStart(2, "0")}-01`);
      to = wibMidnight(`${y}-${String(m).padStart(2, "0")}-01`);
      break;
    }
  }
  const days: string[] = [];
  for (let t = from.getTime(); t < to.getTime(); t += DAY_MS) days.push(wibDay(new Date(t)));
  return { value: p.value, label: p.label, from, to, days };
}
