import Link from "next/link";
import type { ReactNode } from "react";
import type { DeviceHealth } from "@memori-abadi/contracts";
import { cx, timeAgo } from "@/components/ui";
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

export type SignalTone = "ok" | "warn" | "bad" | "ink" | "off";
const SIGNAL: Record<SignalTone, { text: string; mark: string }> = {
  ok: { text: "text-ok", mark: "bg-ok" },
  warn: { text: "text-warn-700", mark: "bg-warn" },
  bad: { text: "text-bad", mark: "bg-bad" },
  ink: { text: "text-ink", mark: "bg-ink" },
  off: { text: "text-muted", mark: "ring-1 ring-inset ring-line-strong" },
};

/** Status as a small square indicator and a mono word, like a lamp on a control panel. */
export function Signal({ tone = "off", children, className }: { tone?: SignalTone; children: ReactNode; className?: string }) {
  const s = SIGNAL[tone];
  return (
    <span className={cx("inline-flex items-center gap-1.5 font-mono text-[0.6875rem] leading-5 font-medium tracking-[0.06em] whitespace-nowrap uppercase", s.text, className)}>
      <span aria-hidden className={cx("size-2 shrink-0", s.mark)} />
      {children}
    </span>
  );
}

/** One line of a spec sheet: label, dotted leader, value. */
export function SpecRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline gap-2", className)}>
      <dt className="shrink-0 text-[0.8125rem] text-muted">{label}</dt>
      <span aria-hidden className="min-w-4 flex-1 border-b border-dotted border-line-strong" />
      <dd className="min-w-0 text-right text-[0.8125rem] text-ink">{children}</dd>
    </div>
  );
}

export function IssueSignal({ issue }: { issue: Issue }) {
  return <Signal tone={issue.severity === "CRITICAL" ? "bad" : "warn"}>{issue.label}</Signal>;
}

export function StatusDot({ status }: { status: PhotoboxSummary["status"] }) {
  const label = status === "online" ? "Online" : status === "offline" ? "Offline" : "Not activated";
  return <Signal tone={status === "online" ? "ok" : status === "offline" ? "bad" : "off"}>{label}</Signal>;
}

export function HardwareState({ state }: { state: string | undefined }) {
  if (!state) return <span className="font-mono text-[0.6875rem] tracking-[0.06em] text-muted uppercase">Not reported</span>;
  if (state === "connected" || state === "ready" || state === "idle") return <Signal tone="ok">{state}</Signal>;
  if (state === "error" || state === "disconnected") return <Signal tone="bad">{state}</Signal>;
  return <Signal tone="ink">{state}</Signal>;
}

/** Paper left as a bar. The number is always written next to it. */
export function PaperBar({ remaining, capacity = 400 }: { remaining: number | null | undefined; capacity?: number }) {
  if (remaining == null) return <span className="font-mono text-sm text-muted">—</span>;
  const pct = Math.max(0, Math.min(1, remaining / capacity));
  const tone = remaining === 0 ? "bg-bad" : remaining <= 20 ? "bg-warn" : "bg-ink";
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-2 w-full min-w-16 bg-cream-200 ring-1 ring-line-strong ring-inset" aria-hidden>
        <div className={cx("h-full", tone)} style={{ width: `${Math.max(pct * 100, remaining > 0 ? 2 : 0)}%` }} />
      </div>
      <span className={cx("num text-[0.8125rem] whitespace-nowrap", remaining <= 20 ? "font-semibold text-bad" : "text-ink")}>
        {remaining}
        <span className="text-muted"> left</span>
      </span>
    </div>
  );
}

/** One photobox on a monitoring wall or dashboard grid, like an equipment tag. The whole card opens its detail page. */
export function PhotoboxCard({ box, href }: { box: PhotoboxSummary; href: string }) {
  const h = box.health;
  const critical = box.issues.some((i) => i.severity === "CRITICAL") || box.status === "offline" || box.licenseOff;
  return (
    <Link href={href} className="group block focus-visible:outline-none">
      <article
        className={cx(
          "flex h-full flex-col border border-line bg-paper transition-colors group-hover:border-ink group-focus-visible:border-ink",
          critical && "border-l-[3px] border-l-bad group-hover:border-l-bad group-focus-visible:border-l-bad",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-2">
          <StatusDot status={box.status} />
          <span className="font-mono text-[0.6875rem] text-muted">
            {box.status === "never" ? "not activated" : `seen ${timeAgo(box.lastSeenAt)}`}
          </span>
        </div>

        <div className="px-4 pt-3">
          <p className="truncate font-display text-[1.0625rem] font-semibold text-ink group-hover:underline group-hover:underline-offset-4">{box.name}</p>
          <p className="truncate text-xs text-muted">{box.location ?? "No location set"}</p>
        </div>

        <dl className="mt-3 space-y-1.5 px-4">
          <SpecRow label="Camera"><HardwareState state={h?.camera?.state} /></SpecRow>
          <SpecRow label="Printer"><HardwareState state={h?.printer?.state} /></SpecRow>
          <SpecRow label="Hardware agent">
            {h?.agentConnected === true ? (
              <Signal tone="ok">Connected{h.agentVersion ? ` ${h.agentVersion}` : ""}</Signal>
            ) : h?.agentConnected === false ? (
              <Signal tone="bad">Disconnected</Signal>
            ) : (
              <HardwareState state={undefined} />
            )}
          </SpecRow>
          <div className="flex items-center gap-3 pt-1">
            <dt className="shrink-0 text-[0.8125rem] text-muted">Paper</dt>
            <dd className="min-w-0 flex-1">
              <PaperBar remaining={h?.printer?.mediaRemaining} />
            </dd>
          </div>
        </dl>

        {box.issues.length || box.licenseOff ? (
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5 px-4">
            {box.licenseOff ? (
              <li>
                <Signal tone="bad">License off</Signal>
              </li>
            ) : null}
            {box.issues.map((i) => (
              <li key={i.label}>
                <IssueSignal issue={i} />
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-auto pt-4">
          <dl className="flex items-baseline gap-x-3 border-t border-line px-4 py-2 text-[0.8125rem]">
            {box.paidToday !== undefined || box.printsToday !== undefined ? (
              <>
                <dt className="label">Today</dt>
                <dd className="num text-ink">
                  {box.paidToday !== undefined ? formatIdr(box.paidToday) : null}
                  {box.paidToday !== undefined && box.printsToday !== undefined ? <span className="text-muted"> · </span> : null}
                  {box.printsToday !== undefined ? `${box.printsToday} prints` : null}
                </dd>
              </>
            ) : null}
            <dt className="sr-only">App version</dt>
            <dd className="num ml-auto text-xs text-muted">{box.appVersion ? `app v${box.appVersion}` : "app —"}</dd>
          </dl>
        </div>
      </article>
    </Link>
  );
}

const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

/** Most-used frames, as a ranked ledger with share bars (one series, the leader in red). */
export function TopFrames({ frames, empty }: { frames: FrameUse[]; empty?: string }) {
  if (!frames.length) return <p className="py-6 text-center text-sm text-muted">{empty ?? "No prints in this period yet."}</p>;
  const max = Math.max(...frames.map((f) => f.prints));
  return (
    <ol className="divide-y divide-line">
      {frames.map((f, i) => (
        <li key={f.frame} className="grid grid-cols-[1.75rem_1fr_auto] items-baseline gap-x-3 py-2 first:pt-0 last:pb-0">
          <span className="num text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
          <span className="truncate text-sm text-ink" title={f.frame}>{f.frame}</span>
          <span className="num text-right text-sm text-ink">
            {f.prints}
            <span className="ml-2 inline-block w-9 text-muted">{pct.format(f.share)}</span>
          </span>
          <span />
          <div className="col-span-2 mt-1.5 h-[3px] bg-cream-200" aria-hidden>
            <div className={cx("h-full", i === 0 ? "bg-brand" : "bg-ink")} style={{ width: `${(f.prints / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Small mono "more" link for the right side of a `CardTitle` or section rule. */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-mono text-[0.6875rem] tracking-[0.06em] whitespace-nowrap text-muted uppercase hover:text-ink hover:underline hover:underline-offset-4">
      {children} →
    </Link>
  );
}

/** Section heading on a page: serif title, optional mono note, a hairline rule to the right edge. */
export function SectionRule({ title, note, action, className }: { title: string; note?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1", className)}>
      <h2 className="text-xl">{title}</h2>
      {note ? <span className="num text-xs text-muted">{note}</span> : null}
      <span aria-hidden className="min-w-8 flex-1 border-b border-line" />
      {action}
    </div>
  );
}
