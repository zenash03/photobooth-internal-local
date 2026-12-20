import Link from "next/link";
import type { DeviceHealth } from "@memori-abadi/contracts";
import { Badge, Card, cx, timeAgo } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import type { Issue } from "@/lib/server/monitoring/rules";
import type { FrameUse } from "@/lib/server/stats";

export type PhotoboxSummary = {
  id: string;
  name: string;
  location: string | null;
  appVersion: string | null;
  lastSeenAt: Date | null;
  status: "online" | "offline" | "never";
  health: DeviceHealth | null;
  issues: Issue[];
  licenseOff: boolean;
  paidToday?: number;
  printsToday?: number;
};

export function StatusDot({ status }: { status: PhotoboxSummary["status"] }) {
  const label = status === "online" ? "Online" : status === "offline" ? "Offline" : "Not activated";
  const tone = status === "online" ? "green" : status === "offline" ? "red" : "zinc";
  return (
    <Badge tone={tone}>
      <span aria-hidden className={cx("size-1.5 rounded-full", status === "online" ? "bg-ok" : status === "offline" ? "bg-bad" : "bg-muted")} />
      {label}
    </Badge>
  );
}

export function HardwareState({ state }: { state: string | undefined }) {
  if (!state) return <span className="text-muted">Not reported</span>;
  if (state === "connected" || state === "ready" || state === "idle") return <Badge tone="green">✓ {cap(state)}</Badge>;
  if (state === "error" || state === "disconnected") return <Badge tone="red">✕ {cap(state)}</Badge>;
  return <Badge>{cap(state)}</Badge>;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Paper left as a bar. The number is always written next to it. */
export function PaperBar({ remaining, capacity = 400 }: { remaining: number | null | undefined; capacity?: number }) {
  if (remaining == null) return <span className="text-sm text-muted">—</span>;
  const pct = Math.max(0, Math.min(1, remaining / capacity));
  const tone = remaining === 0 ? "bg-bad" : remaining <= 20 ? "bg-warn" : "bg-accent";
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full min-w-16 overflow-hidden rounded-full bg-cream-200" aria-hidden>
        <div className={cx("h-full rounded-full", tone)} style={{ width: `${Math.max(pct * 100, remaining > 0 ? 3 : 0)}%` }} />
      </div>
      <span className="text-sm font-semibold whitespace-nowrap text-ink tabular-nums">{remaining} left</span>
    </div>
  );
}

/** One photobox on a monitoring wall or dashboard grid. The whole card opens its detail page. */
export function PhotoboxCard({ box, href }: { box: PhotoboxSummary; href: string }) {
  const h = box.health;
  const critical = box.issues.some((i) => i.severity === "CRITICAL") || box.status === "offline" || box.licenseOff;
  return (
    <Link href={href} className="group block focus-visible:outline-none">
      <Card
        className={cx(
          "h-full transition-shadow group-hover:shadow-[var(--shadow-lift)] group-focus-visible:ring-2 group-focus-visible:ring-brand",
          critical && "border-bad/40",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-base font-semibold text-ink">{box.name}</p>
            <p className="truncate text-xs text-muted">{box.location ?? "No location set"}</p>
          </div>
          <StatusDot status={box.status} />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted">Camera</dt>
            <dd className="mt-0.5"><HardwareState state={h?.camera?.state} /></dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Printer</dt>
            <dd className="mt-0.5"><HardwareState state={h?.printer?.state} /></dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted">Hardware agent</dt>
            <dd className="mt-0.5">
              {h?.agentConnected === true ? (
                <Badge tone="green">✓ Connected{h.agentVersion ? ` · ${h.agentVersion}` : ""}</Badge>
              ) : h?.agentConnected === false ? (
                <Badge tone="red">✕ Disconnected</Badge>
              ) : (
                <span className="text-muted">Not reported</span>
              )}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted">Paper</dt>
            <dd className="mt-1"><PaperBar remaining={h?.printer?.mediaRemaining} /></dd>
          </div>
          {box.paidToday !== undefined ? (
            <div>
              <dt className="text-xs text-muted">Revenue today</dt>
              <dd className="mt-0.5 font-semibold text-ink tabular-nums">{formatIdr(box.paidToday)}</dd>
            </div>
          ) : null}
          {box.printsToday !== undefined ? (
            <div>
              <dt className="text-xs text-muted">Prints today</dt>
              <dd className="mt-0.5 font-semibold text-ink tabular-nums">{box.printsToday}</dd>
            </div>
          ) : null}
        </dl>

        {box.issues.length || box.licenseOff ? (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {box.licenseOff ? <Badge tone="red">✕ License off</Badge> : null}
            {box.issues.map((i) => (
              <Badge key={i.label} tone={i.severity === "CRITICAL" ? "red" : "amber"}>
                {i.severity === "CRITICAL" ? "✕" : "▲"} {i.label}
              </Badge>
            ))}
          </div>
        ) : null}

        <p className="mt-4 border-t border-line pt-3 text-xs text-muted">
          {box.status === "never" ? "Waiting for the desktop app to activate" : `Seen ${timeAgo(box.lastSeenAt)}`}
          {box.appVersion ? <span className="font-mono"> · v{box.appVersion}</span> : null}
        </p>
      </Card>
    </Link>
  );
}

const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

/** Most-used frames, as a ranked list with share bars (one series → one color). */
export function TopFrames({ frames, empty }: { frames: FrameUse[]; empty?: string }) {
  if (!frames.length) return <p className="py-6 text-center text-sm text-muted">{empty ?? "No prints in this period yet."}</p>;
  const max = Math.max(...frames.map((f) => f.prints));
  return (
    <ol className="space-y-3">
      {frames.map((f, i) => (
        <li key={f.frame} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 gap-y-1">
          <span className="text-right font-display text-sm font-bold text-muted tabular-nums">{i + 1}</span>
          <span className="truncate text-sm font-medium text-ink" title={f.frame}>{f.frame}</span>
          <span className="text-right text-sm text-ink tabular-nums">
            {f.prints} <span className="text-muted">prints · {pct.format(f.share)}</span>
          </span>
          <span />
          <div className="col-span-2 h-2 overflow-hidden rounded-full bg-cream-200" aria-hidden>
            <div className="h-full rounded-full bg-accent" style={{ width: `${(f.prints / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
