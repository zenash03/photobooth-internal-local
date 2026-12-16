"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { formatIdr, formatIdrShort } from "@/lib/format";
import "./charts.css";

export type RevenueDay = { day: string; amount: number; count: number };

const H = 220;
const M = { top: 16, right: 12, bottom: 28, left: 64 };
const dayFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const num = new Intl.NumberFormat("id-ID");
const longFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function niceMax(v: number, unitFloor: number): number {
  if (v <= 0) return unitFloor;
  const step = 10 ** Math.floor(Math.log10(v));
  const m = v / step;
  return (m <= 2 ? 2 : m <= 5 ? 5 : 10) * step;
}

/** Paid revenue per day: one series, columns from a zero baseline; hover or arrow keys for the exact value. */
/** `unit` picks the number format: rupiah (revenue) or a plain count (prints). */
export function RevenueChart({ data, unit = "idr", label = "Paid revenue per day" }: { data: RevenueDay[]; unit?: "idr" | "count"; label?: string }) {
  const fmt = unit === "idr" ? formatIdr : (n: number) => num.format(n);
  const fmtShort = unit === "idr" ? formatIdrShort : (n: number) => num.format(n);
  const [active, setActive] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setW(Math.max(320, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const max = niceMax(Math.max(...data.map((d) => d.amount), 0), unit === "idr" ? 100_000 : 10);
  const plotW = W - M.left - M.right;
  const band = plotW / Math.max(data.length, 1);
  const barW = Math.max(2, Math.min(28, band * 0.7));
  const x = (i: number) => M.left + band * i + band / 2;
  const y = (v: number) => M.top + (1 - v / max) * (H - M.top - M.bottom);
  const labelEvery = Math.ceil(data.length / Math.max(2, Math.floor(plotW / 64)));
  const hovered = active !== null ? data[active] : undefined;
  const total = data.reduce((s, d) => s + d.amount, 0);

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? data.length) - 1));
    else if (e.key === "ArrowRight") setActive((a) => Math.min(data.length - 1, (a ?? -1) + 1));
    else if (e.key === "Escape") setActive(null);
  };

  return (
    <div ref={boxRef} className="viz-root relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        className="block touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        role="img"
        aria-label={`${label}, ${data.length} days, total ${fmt(total)}. Use arrow keys for each day.`}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
        onPointerLeave={() => setActive(null)}
      >
        {[0, max / 2, max].map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} stroke={v === 0 ? "var(--axis)" : "var(--gridline)"} strokeWidth={1} />
            <text x={M.left - 8} y={y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--text-secondary)">
              {fmtShort(v)}
            </text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={d.day} onPointerEnter={() => setActive(i)}>
            {/* Full-height hit area so thin or zero bars are still easy to hover. */}
            <rect x={M.left + band * i} y={M.top} width={band} height={H - M.top - M.bottom} fill="transparent" />
            {active === i ? <rect x={M.left + band * i} y={M.top} width={band} height={H - M.top - M.bottom} fill="var(--gridline)" opacity={0.5} /> : null}
            {d.amount > 0 ? (
              <rect x={x(i) - barW / 2} y={y(d.amount)} width={barW} height={Math.max(1, y(0) - y(d.amount))} rx={Math.min(2, barW / 4)} fill="var(--series-1)" />
            ) : null}
            {i % labelEvery === 0 ? (
              <text x={x(i)} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--text-secondary)">
                {dayFmt.format(new Date(`${d.day}T00:00:00Z`))}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
      {hovered && active !== null ? (
        <div
          className="pointer-events-none absolute top-0 rounded-md border border-line bg-white px-2.5 py-1.5 text-xs shadow-sm"
          style={{ left: `${(x(active) / W) * 100}%`, transform: x(active) > W * 0.7 ? "translateX(calc(-100% - 8px))" : "translateX(8px)" }}
        >
          <p className="text-sm font-semibold text-[color:var(--text-primary)]">{unit === "idr" ? fmt(hovered.amount) : `${fmt(hovered.amount)} sheets`}</p>
          <p className="text-[color:var(--text-secondary)]">
            {hovered.count} {unit === "idr" ? "paid" : "print jobs"} · {longFmt.format(new Date(`${hovered.day}T00:00:00Z`))}
          </p>
        </div>
      ) : null}
    </div>
  );
}
