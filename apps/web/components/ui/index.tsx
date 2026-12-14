import type { ComponentProps, ReactNode } from "react";
import Link from "next/link";

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1 text-sm text-muted">{eyebrow}</div> : null}
        <h1 className="text-2xl font-bold text-ink sm:text-[1.7rem]">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-sm text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("rounded-[var(--radius-card)] border border-line bg-white p-5 shadow-[var(--shadow-card)]", className)} {...props} />;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-[0.95rem] font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export type Tone = "green" | "red" | "amber" | "zinc" | "blue" | "brand";
const TONES: Record<Tone, string> = {
  green: "bg-ok-50 text-ok ring-ok/25",
  red: "bg-bad-50 text-bad ring-bad/25",
  amber: "bg-warn-50 text-warn-700 ring-warn/30",
  zinc: "bg-cream-200 text-muted ring-line",
  blue: "bg-accent-50 text-accent-600 ring-accent/25",
  brand: "bg-brand-50 text-brand-600 ring-brand/25",
};

export function Badge({ tone = "zinc", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset", TONES[tone])}>
      {children}
    </span>
  );
}

const BUTTON = {
  primary: "bg-brand text-white shadow-sm hover:bg-brand-600",
  secondary: "bg-white text-ink ring-1 ring-inset ring-line hover:bg-cream",
  danger: "bg-bad text-white hover:bg-bad/90",
  ghost: "text-muted hover:bg-cream-200 hover:text-ink",
} as const;
export type ButtonVariant = keyof typeof BUTTON;

export function buttonClass(variant: ButtonVariant = "primary", className?: string): string {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    BUTTON[variant],
    className,
  );
}

export function Button({ variant = "primary", className, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({ variant = "primary", className, ...props }: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}

export const inputClass =
  "block w-full rounded-xl border-0 bg-white px-3.5 py-2.5 text-sm text-ink ring-1 ring-inset ring-line placeholder:text-muted/70 focus:ring-2 focus:ring-inset focus:ring-brand focus:outline-none";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl bg-bad-50 px-3.5 py-2.5 text-sm text-bad">
      {message}
    </p>
  );
}

export function FormSuccess({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <p className="rounded-xl bg-ok-50 px-3.5 py-2.5 text-sm text-ok">{message}</p>;
}

export function EmptyState({ children, title }: { children?: ReactNode; title?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-10 text-center">
      <EmptyIllustration />
      {title ? <p className="font-display text-base font-semibold text-ink">{title}</p> : null}
      {children ? <div className="max-w-md text-sm text-muted">{children}</div> : null}
    </div>
  );
}

/** Three tilted photo strips: the product's visual motif. */
export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 72" className={cx("h-16 w-28", className)} aria-hidden>
      {[
        { x: 22, r: -10, fill: "#fdece5" },
        { x: 50, r: 0, fill: "#ffffff" },
        { x: 78, r: 10, fill: "#e3f1f7" },
      ].map((s) => (
        <g key={s.x} transform={`rotate(${s.r} ${s.x + 10} 36)`}>
          <rect x={s.x} y={6} width={20} height={60} rx={3} fill={s.fill} stroke="#e9dfd3" />
          {[10, 26, 42].map((y) => (
            <rect key={y} x={s.x + 3} y={y} width={14} height={13} rx={2} fill="#f6ebdd" />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function Table({ head, children }: { head: Array<string | { label: string; align?: "right" }>; children: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto px-5">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b border-line">
            {head.map((h) => {
              const label = typeof h === "string" ? h : h.label;
              const right = typeof h !== "string" && h.align === "right";
              return (
                <th key={label} className={cx("px-3 py-2 text-xs font-semibold tracking-wide text-muted uppercase", right ? "text-right" : "text-left")}>
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cx("px-3 py-2.5 align-middle text-ink/90", className)} {...props} />;
}

/** A number with a label: the dashboards' building block. */
export function Stat({
  label,
  value,
  note,
  tone,
  href,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
  tone?: "bad" | "warn" | "ok" | undefined;
  href?: string | undefined;
}) {
  const body = (
    <Card className={cx("h-full", href && "transition-shadow hover:shadow-[var(--shadow-lift)]")}>
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1.5 font-display text-[1.75rem] leading-tight font-bold text-ink tabular-nums">{value}</p>
      {note ? (
        <p className={cx("mt-1 text-xs", tone === "bad" ? "font-semibold text-bad" : tone === "warn" ? "font-semibold text-warn-700" : tone === "ok" ? "text-ok" : "text-muted")}>
          {note}
        </p>
      ) : null}
    </Card>
  );
  return href ? (
    <Link href={href} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "Asia/Jakarta" });
const dateTimeFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

export function formatDate(d: Date | null | undefined): string {
  return d ? dateFmt.format(d) : "—";
}

export function formatDateTime(d: Date | null | undefined): string {
  return d ? `${dateTimeFmt.format(d)} WIB` : "—";
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
/** "2 minutes ago", for last-seen times. */
export function timeAgo(d: Date | null | undefined, now = new Date()): string {
  if (!d) return "never";
  const s = Math.round((d.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(s);
  if (abs < 45) return "just now";
  if (abs < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(s / 3600), "hour");
  return rtf.format(Math.round(s / 86400), "day");
}
