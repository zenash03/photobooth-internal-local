"use client";

import { useState } from "react";
import "./charts.css";

type BucketState = "online" | "degraded" | "offline" | "inactive";
export type StripBucket = { start: string; end: string; state: BucketState };

const STATE: Record<BucketState, { color: string; label: string }> = {
  online: { color: "var(--status-good)", label: "Online" },
  degraded: { color: "var(--status-warning)", label: "Online, camera or printer problem" },
  offline: { color: "var(--status-critical)", label: "Offline" },
  inactive: { color: "var(--status-none)", label: "Not activated yet" },
};

const time = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Jakarta" });

/** 24 h of 15-minute status cells. Status colour always comes with words (legend, readout). */
export function AvailabilityStrip({ buckets, uptimePercent }: { buckets: StripBucket[]; uptimePercent: number | null }) {
  const [active, setActive] = useState<number | null>(null);
  const hovered = active !== null ? buckets[active] : undefined;
  const ticks = [0, 24, 48, 72].map((i) => buckets[i]).filter((b): b is StripBucket => Boolean(b));
  const used = new Set(buckets.map((b) => b.state));

  return (
    <div className="viz-root">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p className="flex items-baseline gap-2">
          {uptimePercent !== null ? (
            <>
              <span className="num text-[1.75rem] leading-none text-ink">{uptimePercent}%</span>
              <span className="label">online, last 24 h</span>
            </>
          ) : (
            <span className="label">Last 24 hours</span>
          )}
        </p>
        <p className="min-h-5 font-mono text-xs text-[color:var(--text-primary)]" aria-live="polite">
          {hovered ? (
            <>
              <span className="text-[color:var(--text-secondary)]">
                {time.format(new Date(hovered.start))}–{time.format(new Date(hovered.end))} WIB{" "}
              </span>
              <span className="font-medium uppercase">{STATE[hovered.state].label}</span>
            </>
          ) : (
            <span className="text-[color:var(--text-secondary)]">Point at a frame for its time</span>
          )}
        </p>
      </div>
      {/* A strip of film: sprocket rows above and below, one 15-minute frame per cell. */}
      <div className="bg-ink px-1.5">
        <div className="film-edge" aria-hidden />
        <div className="flex h-10 gap-px" role="list" aria-label="Availability, last 24 hours, 15-minute blocks" onPointerLeave={() => setActive(null)}>
          {buckets.map((b, i) => (
            <div
              key={b.start}
              role="listitem"
              tabIndex={0}
              aria-label={`${time.format(new Date(b.start))}–${time.format(new Date(b.end))}: ${STATE[b.state].label}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="min-w-0 flex-1 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-paper"
              style={{ background: STATE[b.state].color, opacity: active === null || active === i ? 1 : 0.5 }}
            />
          ))}
        </div>
        <div className="film-edge" aria-hidden />
      </div>
      <div className="relative mt-1.5 h-4 font-mono text-[0.6875rem] text-[color:var(--text-secondary)]">
        {ticks.map((b, i) => (
          <span key={b.start} className="absolute" style={{ left: `${(i * 100) / 4}%` }}>
            {time.format(new Date(b.start))}
          </span>
        ))}
        <span className="absolute right-0">now</span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-2.5 text-xs text-[color:var(--text-secondary)]">
        {(Object.keys(STATE) as BucketState[])
          .filter((s) => used.has(s))
          .map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span className="inline-block size-2.5" style={{ background: STATE[s].color }} aria-hidden />
              {STATE[s].label}
            </li>
          ))}
      </ul>
    </div>
  );
}
