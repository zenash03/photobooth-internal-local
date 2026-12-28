import Link from "next/link";
import type { ReactNode } from "react";
import { categoryCounts, categoryKey, scheduleStatus } from "@memori-abadi/contracts";
import { Badge, cx } from "@/components/ui";

export const framePreviewUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/preview.png?v=${f.version}`;
export const frameOverlayUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/overlay.png?v=${f.version}`;

/** One frame: its preview, name and badges, plus whatever actions the page adds. */
export function FrameCard({
  frame,
  photos,
  badges,
  children,
}: {
  frame: { id: string; name: string; version: number; format: string; categories?: string[]; availableFrom?: Date | null; availableUntil?: Date | null };
  photos: number;
  badges?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="flex gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex h-44 w-32 shrink-0 items-center justify-center rounded-md bg-cream-200 p-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
        <img src={framePreviewUrl(frame)} alt={`Preview of ${frame.name}`} loading="lazy" className="max-h-full max-w-full rounded-sm shadow-sm" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="truncate font-display text-base font-semibold text-ink">{frame.name}</h3>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="blue">{frame.format === "POSTCARD" ? "Postcard · no cut" : frame.format === "STRIP_PAIR" ? "Two strips · cut" : "Strip · cut"}</Badge>
          <Badge>
            {photos} photo{photos === 1 ? "" : "s"}
          </Badge>
          <ScheduleBadge frame={frame} />
          {badges}
        </div>
        {frame.categories?.length ? (
          <ul className="flex flex-wrap gap-1.5" aria-label="Categories">
            {frame.categories.map((c) => (
              <li key={c} className="rounded-full bg-accent-50 px-2.5 py-0.5 text-xs font-semibold text-accent-600">
                {c}
              </li>
            ))}
          </ul>
        ) : null}
        {children}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------
// Category filter (?category=<name>, or ?category=none for frames without one)
// ---------------------------------------------------------------------------

export const NO_CATEGORY = "none";

/** Frames matching the chosen filter. An unknown category simply matches nothing. */
export function filterByCategory<T extends { categories: string[] }>(frames: T[], category: string | undefined): T[] {
  if (!category) return frames;
  if (category === NO_CATEGORY) return frames.filter((f) => f.categories.length === 0);
  const key = categoryKey(category);
  return frames.filter((f) => f.categories.some((c) => categoryKey(c) === key));
}

/** Chips for "All", every category in use (with counts) and "No category". */
export function CategoryFilter({ frames, active, href }: { frames: Array<{ categories: string[] }>; active: string | undefined; href: (category: string | null) => string }) {
  const counts = categoryCounts(frames);
  if (counts.length === 0) return null;
  const none = frames.filter((f) => f.categories.length === 0).length;
  const activeKey = active && active !== NO_CATEGORY ? categoryKey(active) : active;
  const chip = (label: string, count: number, value: string | null, on: boolean) => (
    <Link
      key={value ?? "*"}
      href={href(value)}
      scroll={false}
      aria-current={on ? "true" : undefined}
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-inset transition-colors",
        on ? "bg-brand text-white ring-brand" : "bg-white text-ink ring-line hover:bg-cream",
      )}
    >
      {label}
      <span className={cx("text-xs", on ? "text-white/80" : "text-muted")}>{count}</span>
    </Link>
  );
  return (
    <nav aria-label="Filter by category" className="mb-6 flex flex-wrap gap-2">
      {chip("All", frames.length, null, !active)}
      {counts.map((c) => chip(c.name, c.count, c.name, activeKey === categoryKey(c.name)))}
      {none ? chip("No category", none, NO_CATEGORY, active === NO_CATEGORY) : null}
    </nav>
  );
}

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/** "Live · until 31 Dec 2026", "Starts 1 Dec 2026", "Ended 31 Dec 2025"; nothing without a schedule. */
function ScheduleBadge({ frame }: { frame: { availableFrom?: Date | null; availableUntil?: Date | null } }) {
  const s = { availableFrom: frame.availableFrom ?? null, availableUntil: frame.availableUntil ?? null };
  const status = scheduleStatus(s, new Date());
  if (status === "always") return null;
  const lastDay = s.availableUntil ? DAY.format(new Date(s.availableUntil.getTime() - 86_400_000)) : null;
  if (status === "upcoming") return <Badge tone="amber">Starts {DAY.format(s.availableFrom!)}</Badge>;
  if (status === "ended") return <Badge tone="zinc">Schedule ended {lastDay}</Badge>;
  return <Badge tone="green">{lastDay ? `Scheduled · until ${lastDay}` : `Scheduled · since ${DAY.format(s.availableFrom!)}`}</Badge>;
}
