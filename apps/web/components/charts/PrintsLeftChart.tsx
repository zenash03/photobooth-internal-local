"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import "./charts.css";

export type PrintsPoint = { at: string; value: number };

const H = 220;
const GAP_MS = 15 * 60_000;
const M = { top: 16, right: 56, bottom: 28, left: 44 };
const time = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Jakarta" });
const dayTime = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" });
const num = new Intl.NumberFormat("en-US");

function niceMax(v: number): number {
  if (v <= 10) return 10;
  const step = 10 ** Math.floor(Math.log10(v));
  return Math.ceil(v / step) * step;
}

/** Prints left on the loaded media over time: one series, so no legend; crosshair and readout on hover or arrow keys. */
export function PrintsLeftChart({ points, from, to }: { points: PrintsPoint[]; from: string; to: string }) {
  const [active, setActive] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // Draw in CSS pixels at the container's width, so text and strokes keep their real size.
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setW(Math.max(320, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const t0 = new Date(from).getTime();
  const t1 = new Date(to).getTime();

  const geo = useMemo(() => {
    const max = niceMax(Math.max(...points.map((p) => p.value), 1));
    const x = (t: number) => M.left + ((t - t0) / (t1 - t0)) * (W - M.left - M.right);
    const y = (v: number) => M.top + (1 - v / max) * (H - M.top - M.bottom);
    const xy = points.map((p) => ({ x: x(new Date(p.at).getTime()), y: y(p.value), ...p }));
    // Break the line where the booth sent nothing for a while (offline): no invented data across gaps.
    const segments: Array<typeof xy> = [];
    xy.forEach((p, i) => {
      const prev = xy[i - 1];
      if (!prev || new Date(p.at).getTime() - new Date(prev.at).getTime() > GAP_MS) segments.push([p]);
      else segments.at(-1)!.push(p);
    });
    const toPath = (seg: typeof xy) => seg.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join("");
    const line = segments.map(toPath).join("");
    const area = segments
      .filter((seg) => seg.length > 1)
      .map((seg) => `${toPath(seg)}L${seg.at(-1)!.x.toFixed(1)},${y(0)}L${seg[0]!.x.toFixed(1)},${y(0)}Z`)
      .join("");
    const yTicks = [0, max / 2, max];
    const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => t0 + f * (t1 - t0));
    return { xy, line, area, yTicks, xTicks, x, y };
  }, [points, t0, t1, W]);

  if (points.length < 2) {
    return (
      <div ref={boxRef}>
        <p className="py-8 text-center text-sm text-muted">Not enough data yet. The booth reports prints left with each heartbeat.</p>
      </div>
    );
  }

  const last = geo.xy.at(-1)!;
  const hovered = active !== null ? geo.xy[active] : undefined;

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    geo.xy.forEach((p, i) => {
      if (Math.abs(p.x - px) < Math.abs(geo.xy[best]!.x - px)) best = i;
    });
    setActive(best);
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === "ArrowLeft") setActive((a) => Math.max(0, (a ?? geo.xy.length) - 1));
    else if (e.key === "ArrowRight") setActive((a) => Math.min(geo.xy.length - 1, (a ?? -1) + 1));
    else if (e.key === "Escape") setActive(null);
  };

  return (
    <div ref={boxRef} className="viz-root relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        width={W}
        height={H}
        className="block h-auto w-full touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        role="img"
        aria-label={`Prints left over the last 24 hours. Now ${last.value}.`}
        tabIndex={0}
        onPointerMove={onMove}
        onPointerLeave={() => setActive(null)}
        onKeyDown={onKey}
        onBlur={() => setActive(null)}
      >
        {geo.yTicks.map((v) => (
          <g key={v}>
            <line x1={M.left} x2={W - M.right} y1={geo.y(v)} y2={geo.y(v)} stroke={v === 0 ? "var(--axis)" : "var(--gridline)"} strokeWidth={1} />
            <text x={M.left - 8} y={geo.y(v)} dy="0.32em" textAnchor="end" fontSize={10.5} fill="var(--text-secondary)">
              {num.format(v)}
            </text>
          </g>
        ))}
        {geo.xTicks.map((t, i) => (
          <text key={t} x={geo.x(t)} y={H - 8} textAnchor={i === 0 ? "start" : i === 4 ? "end" : "middle"} fontSize={10.5} fill="var(--text-secondary)">
            {i === 4 ? "now" : time.format(new Date(t))}
          </text>
        ))}
        <path d={geo.area} fill="var(--series-1)" opacity={0.05} />
        <path d={geo.line} fill="none" stroke="var(--series-1)" strokeWidth={1.5} strokeLinejoin="miter" strokeLinecap="square" />
        <rect x={last.x - 3.5} y={last.y - 3.5} width={7} height={7} fill="var(--series-2)" />
        <text x={last.x + 8} y={last.y} dy="0.32em" fontSize={12} fontWeight={500} fill="var(--series-2)">
          {num.format(last.value)}
        </text>
        {hovered ? (
          <g pointerEvents="none">
            <line x1={hovered.x} x2={hovered.x} y1={M.top} y2={H - M.bottom} stroke="var(--axis)" strokeWidth={1} strokeDasharray="2 3" />
            <rect x={hovered.x - 3.5} y={hovered.y - 3.5} width={7} height={7} fill="var(--surface-1)" stroke="var(--series-1)" strokeWidth={1.5} />
          </g>
        ) : null}
      </svg>
      {hovered ? (
        <div
          className="pointer-events-none absolute top-0 border border-ink bg-paper px-2.5 py-1.5 text-xs"
          style={{ left: `${(hovered.x / W) * 100}%`, transform: hovered.x > W * 0.7 ? "translateX(calc(-100% - 8px))" : "translateX(8px)" }}
        >
          <p className="num text-sm text-[color:var(--text-primary)]">{num.format(hovered.value)} prints left</p>
          <p className="font-mono text-[0.6875rem] text-[color:var(--text-secondary)]">{dayTime.format(new Date(hovered.at))} WIB</p>
        </div>
      ) : null}
    </div>
  );
}
