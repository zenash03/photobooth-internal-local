import Link from "next/link";
import type { ReactNode } from "react";
import type { DeviceHealth } from "@memori-abadi/contracts";
import { BoothArt, type BoothMood } from "@/components/Art";
import { cx, timeAgo } from "@/components/ui";
import { formatIdr } from "@/lib/format";
import { PAPER_LOW_AT, type Issue } from "@/lib/server/monitoring/rules";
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

/** Status as a dot and a word. */
export function Signal({ tone = "off", children, className }: { tone?: SignalTone; children: ReactNode; className?: string }) {
  const s = SIGNAL[tone];
  return (
    <span className={cx("inline-flex items-center gap-1.5 text-[0.8125rem] leading-5 font-medium whitespace-nowrap", s.text, className)}>
      <span aria-hidden className={cx("size-2 shrink-0 rounded-full", s.mark)} />
      {children}
    </span>
  );
}

/** One line of facts: label left, value right. */
export function SpecRow({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cx("flex items-baseline gap-2", className)}>
      <dt className="shrink-0 text-[0.8125rem] text-muted">{label}</dt>
      <span aria-hidden className="min-w-4 flex-1" />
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

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function HardwareState({ state }: { state: string | undefined }) {
  if (!state) return <span className="text-xs font-medium text-muted">Not reported</span>;
  if (state === "connected" || state === "ready" || state === "idle") return <Signal tone="ok">{sentence(state)}</Signal>;
  if (state === "error" || state === "disconnected") return <Signal tone="bad">{sentence(state)}</Signal>;
  return <Signal tone="ink">{sentence(state)}</Signal>;
}

/** Paper left as a bar. The number is always written next to it. */
export function PaperBar({ remaining, capacity = 400 }: { remaining: number | null | undefined; capacity?: number }) {
  if (remaining == null) return <span className="num text-sm text-muted">—</span>;
  const pct = Math.max(0, Math.min(1, remaining / capacity));
  const tone = remaining === 0 ? "bg-bad" : remaining <= 20 ? "bg-warn" : "bg-slate";
  return (
    <div className="flex items-center gap-2.5">
      <div className="h-2 w-full min-w-16 overflow-hidden rounded-sm bg-cream-200" aria-hidden>
        <div className={cx("h-full", tone)} style={{ width: `${Math.max(pct * 100, remaining > 0 ? 2 : 0)}%` }} />
      </div>
      <span className={cx("num text-[0.8125rem] whitespace-nowrap", remaining <= 20 ? "font-semibold text-bad" : "text-ink")}>
        {remaining}
        <span className="text-muted"> left</span>
      </span>
    </div>
  );
}

/** Which drawing shows this booth, and whether it needs a warning tag. */
export function boothMood(box: PhotoboxSummary): { mood: BoothMood; trouble: boolean; words: string; tone: SignalTone } {
  if (box.status === "never") return { mood: "off", trouble: false, words: "Not activated", tone: "off" };
  if (box.licenseOff) return { mood: "off", trouble: false, words: "License off", tone: "bad" };
  if (box.status === "offline") return { mood: "off", trouble: false, words: `Offline, last seen ${timeAgo(box.lastSeenAt)}`, tone: "bad" };
  const paper = box.health?.printer?.mediaRemaining;
  const low = paper != null && paper <= PAPER_LOW_AT;
  const fault = box.issues.find((i) => i.severity === "CRITICAL" && i.label !== "Out of paper");
  const mood: BoothMood = low ? "low" : "on";
  if (fault) return { mood, trouble: true, words: fault.label, tone: "bad" };
  if (low) return { mood, trouble: false, words: paper === 0 ? "Out of paper" : `Paper low, ${paper} prints left`, tone: paper === 0 ? "bad" : "warn" };
  const other = box.issues[0];
  return other ? { mood, trouble: true, words: other.label, tone: "warn" } : { mood, trouble: false, words: "Running", tone: "ok" };
}

const WORD_TONE: Record<SignalTone, string> = { ok: "text-ok", warn: "text-warn-700", bad: "text-bad", ink: "text-ink", off: "text-muted" };

/** A photobox drawn in its state, name and status under it. For a handful of booths; beyond that use `PhotoboxCard`. */
export function PhotoboxPortrait({ box, href }: { box: PhotoboxSummary; href: string }) {
  const m = boothMood(box);
  return (
    <Link href={href} className="group flex items-center gap-4 sm:flex-col sm:gap-0 sm:text-center">
      <BoothArt mood={m.mood} trouble={m.trouble} className="w-28 shrink-0 sm:w-full sm:max-w-[250px]" />
      <span className="min-w-0 sm:mt-2 sm:w-full">
        <span className="block font-display text-[1.375rem] leading-snug font-semibold text-ink underline-offset-4 group-hover:underline sm:truncate">{box.name}</span>
        <span className={cx("mt-0.5 block text-[0.9375rem] font-semibold", WORD_TONE[m.tone])}>{m.words}</span>
      </span>
    </Link>
  );
}

/** One photobox in a grid. The whole card opens its detail page. */
export function PhotoboxCard({ box, href }: { box: PhotoboxSummary; href: string }) {
  const h = box.health;
  const m = boothMood(box);
  return (
    <Link href={href} className="group block h-full">
      <article className="flex h-full flex-col rounded-card border border-line bg-paper p-5 transition-colors group-hover:border-ink">
        <div className="flex items-center gap-4">
          <BoothArt mood={m.mood} trouble={m.trouble} className="-my-1 -ml-2 w-24 shrink-0" />
          <div className="min-w-0">
            <p className="font-display text-xl leading-tight font-semibold text-ink">{box.name}</p>
            <p className="mt-0.5 truncate text-sm text-muted">{box.location ?? "No location set"}</p>
            <p className={cx("mt-1.5 text-sm font-semibold", WORD_TONE[m.tone])}>{m.words}</p>
          </div>
        </div>

        <dl className="mt-4 space-y-1.5 border-t border-line pt-3">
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

        {box.issues.length ? (
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-0.5">
            {box.issues.map((i) => (
              <li key={i.label}>
                <IssueSignal issue={i} />
              </li>
            ))}
          </ul>
        ) : null}

        <p className="num mt-auto flex items-baseline justify-between gap-3 pt-4 text-[0.8125rem] text-muted">
          <span>
            {box.paidToday !== undefined ? <span className="font-semibold text-ink">{formatIdr(box.paidToday)}</span> : null}
            {box.paidToday !== undefined && box.printsToday !== undefined ? ", " : null}
            {box.printsToday !== undefined ? `${box.printsToday} prints today` : box.paidToday !== undefined ? " today" : null}
          </span>
          <span className="whitespace-nowrap">{box.appVersion ? `App ${box.appVersion}` : null}</span>
        </p>
      </article>
    </Link>
  );
}

const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

/** Most-used frames, as a ranked list with share bars (one series, the leader in orange). */
export function TopFrames({ frames, empty }: { frames: FrameUse[]; empty?: string }) {
  if (!frames.length) return <p className="py-6 text-center text-sm text-muted">{empty ?? "No prints in this period yet."}</p>;
  const max = Math.max(...frames.map((f) => f.prints));
  return (
    <ol className="divide-y divide-line">
      {frames.map((f, i) => (
        <li key={f.frame} className="grid grid-cols-[1.75rem_1fr_auto] items-baseline gap-x-3 py-2 first:pt-0 last:pb-0">
          <span className="num text-xs text-muted">{i + 1}</span>
          <span className="truncate text-sm text-ink" title={f.frame}>{f.frame}</span>
          <span className="num text-right text-sm text-ink">
            {f.prints}
            <span className="ml-2 inline-block w-9 text-muted">{pct.format(f.share)}</span>
          </span>
          <span />
          <div className="col-span-2 mt-1.5 h-1 bg-cream-200" aria-hidden>
            <div className={cx("h-full", i === 0 ? "bg-brand" : "bg-slate")} style={{ width: `${(f.prints / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** Small "more" link for the right side of a `CardTitle` or section rule. */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-sm font-medium whitespace-nowrap text-brand-600 underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

/** Section heading on a page, with an optional note and a link on the right. */
export function SectionRule({ title, note, action, className }: { title: string; note?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cx("mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1", className)}>
      <h2 className="text-[1.625rem] leading-tight">{title}</h2>
      {note ? <span className="num text-sm text-muted">{note}</span> : null}
      {action ? <span className="ml-auto">{action}</span> : null}
    </div>
  );
}
