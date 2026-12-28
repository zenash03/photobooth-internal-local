import Link from "next/link";
import type { ReactNode } from "react";
import { categoryCounts, categoryKey, scheduleStatus } from "@memori-abadi/contracts";
import { Badge, cx } from "@/components/ui";

export const framePreviewUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/preview.png?v=${f.version}`;
export const frameOverlayUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/overlay.png?v=${f.version}`;

/** "F-01", "S-12": the frame number printed under each cell of the contact sheet. */
export function frameNumber(prefix: string, index: number): string {
  return `${prefix}-${String(index + 1).padStart(2, "0")}`;
}

/** A contact sheet: frame cells separated by hairlines, the way a lab prints a roll. */
export function ContactSheet({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-[minmax(0,1fr)] border-t border-l border-line md:grid-cols-2 xl:grid-cols-3">{children}</div>;
}

/** One frame on the contact sheet: its print, frame number and caption, plus whatever actions the page adds. */
export function FrameCard({
  frame,
  photos,
  badges,
  number,
  children,
}: {
  frame: { id: string; name: string; version: number; format: string; categories?: string[]; availableFrom?: Date | null; availableUntil?: Date | null };
  photos: number;
  badges?: ReactNode;
  /** Frame number shown under the print, e.g. "F-03". */
  number?: string;
  children?: ReactNode;
}) {
  return (
    <article className="flex min-w-0 gap-4 border-r border-b border-line bg-paper p-3 sm:p-4 md:flex-col">
      <div className="flex h-40 w-28 shrink-0 items-center justify-center border border-line bg-cream-200 p-2 sm:h-44 sm:w-32 md:h-56 md:w-full md:p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
        <img src={framePreviewUrl(frame)} alt={`Preview of ${frame.name}`} loading="lazy" className="max-h-full max-w-full ring-1 ring-ink/15" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline justify-between gap-3 border-b border-line pb-1.5">
          <span className="num shrink-0 text-xs font-semibold whitespace-nowrap text-ink">{number ?? frame.id.slice(0, 4).toUpperCase()}</span>
          <span className="label truncate">
            {frame.format === "POSTCARD" ? "Postcard · no cut" : frame.format === "STRIP_PAIR" ? "Two strips · cut" : "Strip · cut"}
            {" · "}
            {photos} photo{photos === 1 ? "" : "s"}
          </span>
        </div>
        <h3 className="truncate font-display text-base text-ink">{frame.name}</h3>
        {frame.categories?.length ? (
          <ul className="-mt-1 flex flex-wrap gap-x-1 text-xs text-muted" aria-label="Categories">
            {frame.categories.map((c, i) => (
              <li key={c}>
                {i ? <span aria-hidden className="mr-1 text-line-strong">/</span> : null}
                {c}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="flex min-w-0 flex-wrap gap-1.5 [&>span]:max-w-full [&>span]:truncate">
          <ScheduleBadge frame={frame} />
          {badges}
        </div>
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
        "-mr-px -mb-px inline-flex items-baseline gap-2 px-3 py-1.5 text-sm ring-1 ring-inset transition-colors",
        on ? "z-10 bg-ink text-paper ring-ink" : "bg-paper text-ink ring-line-strong hover:bg-cream-200",
      )}
    >
      {label}
      <span className={cx("num text-xs", on ? "text-paper/70" : "text-muted")}>{count}</span>
    </Link>
  );
  return (
    <nav aria-label="Filter by category" className="mb-6 flex flex-wrap items-center gap-y-2">
      <span className="label mr-3">Category</span>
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
