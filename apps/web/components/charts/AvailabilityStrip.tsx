"use client";

import { useState } from "react";
import "./charts.css";

type BucketState = "online" | "degraded" | "offline" | "inactive";
export type StripBucket = { start: string; end: string; state: BucketState };

const STATE: Record<BucketState, { color: string; label: string; icon: string }> = {
  online: { color: "var(--status-good)", label: "Online", icon: "✓" },
  degraded: { color: "var(--status-warning)", label: "Online, camera or printer problem", icon: "▲" },
  offline: { color: "var(--status-critical)", label: "Offline", icon: "✕" },
  inactive: { color: "var(--status-none)", label: "Not activated yet", icon: "–" },
};

const time = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Jakarta" });

/** 24 h of 15-minute status cells. Status color always comes with an icon + label (legend, tooltip). */
export function AvailabilityStrip({ buckets, uptimePercent }: { buckets: StripBucket[]; uptimePercent: number | null }) {
  const [active, setActive] = useState<number | null>(null);
  const hovered = active !== null ? buckets[active] : undefined;
  const ticks = [0, 24, 48, 72].map((i) => buckets[i]).filter((b): b is StripBucket => Boolean(b));
  const used = new Set(buckets.map((b) => b.state));

  return (
    <div className="viz-root">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <p className="text-sm text-[color:var(--text-secondary)]">
          Last 24 hours
          {uptimePercent !== null ? (
            <>
              {" · "}
              <span className="font-semibold text-[color:var(--text-primary)]">{uptimePercent}%</span> online
            </>
          ) : null}
        </p>
        <p className="min-h-5 text-sm text-[color:var(--text-primary)]" aria-live="polite">
          {hovered ? (
            <>
              <span className="font-semibold">
                {STATE[hovered.state].icon} {STATE[hovered.state].label}
              </span>
              <span className="text-[color:var(--text-secondary)]">
                {" "}
                {time.format(new Date(hovered.start))}–{time.format(new Date(hovered.end))} WIB
              </span>
            </>
          ) : null}
        </p>
      </div>
      <div className="flex h-9 gap-[2px]" role="list" aria-label="Availability, last 24 hours, 15-minute blocks" onPointerLeave={() => setActive(null)}>
        {buckets.map((b, i) => (
          <div
            key={b.start}
            role="listitem"
            tabIndex={0}
            aria-label={`${time.format(new Date(b.start))}–${time.format(new Date(b.end))}: ${STATE[b.state].label}`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="min-w-0 flex-1 rounded-[2px] outline-offset-2 transition-opacity focus-visible:outline-2 focus-visible:outline-zinc-900"
            style={{ background: STATE[b.state].color, opacity: active === null || active === i ? 1 : 0.55 }}
          />
        ))}
      </div>
      <div className="relative mt-1.5 h-4 text-xs text-[color:var(--text-secondary)]">
        {ticks.map((b, i) => (
          <span key={b.start} className="absolute" style={{ left: `${(i * 100) / 4}%` }}>
            {time.format(new Date(b.start))}
          </span>
        ))}
        <span className="absolute right-0">now</span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[color:var(--text-secondary)]">
        {(Object.keys(STATE) as BucketState[])
          .filter((s) => used.has(s))
          .map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-[2px]" style={{ background: STATE[s].color }} aria-hidden />
              {STATE[s].label}
            </li>
          ))}
      </ul>
    </div>
  );
}
