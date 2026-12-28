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
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-ink pb-4">
      <div className="min-w-0">
        {eyebrow ? <div className="label mb-2">{eyebrow}</div> : null}
        <h1 className="text-[1.75rem] leading-[1.15] text-ink sm:text-[2rem]">{title}</h1>
        {description ? <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function Card({ className, ...props }: ComponentProps<"section">) {
  return <section className={cx("border border-line bg-paper p-5", className)} {...props} />;
}

export function CardTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="-mx-5 -mt-5 mb-4 flex min-h-11 items-center justify-between gap-3 border-b border-line px-5 py-2.5">
      <h2 className="font-sans text-[0.8125rem] font-semibold tracking-[0.02em] text-ink uppercase">{children}</h2>
      {action}
    </div>
  );
}

export type Tone = "green" | "red" | "amber" | "zinc" | "blue" | "brand";
const TONES: Record<Tone, string> = {
  green: "text-ok ring-ok/50",
  red: "bg-bad text-white ring-bad",
  amber: "bg-warn-50 text-warn-700 ring-warn/60",
  zinc: "text-muted ring-line-strong",
  blue: "text-accent-600 ring-accent/50",
  brand: "text-brand-600 ring-brand/60",
};

export function Badge({ tone = "zinc", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center gap-1 px-1.5 py-px font-mono text-[0.6875rem] leading-[1.35rem] font-medium tracking-[0.04em] whitespace-nowrap uppercase ring-1 ring-inset", TONES[tone])}>
      {children}
    </span>
  );
}

const BUTTON = {
  primary: "bg-ink text-paper ring-1 ring-inset ring-ink hover:bg-brand hover:ring-brand",
  secondary: "bg-paper text-ink ring-1 ring-inset ring-ink hover:bg-ink hover:text-paper",
  danger: "bg-paper text-bad ring-1 ring-inset ring-bad hover:bg-bad hover:text-white",
  ghost: "text-muted underline-offset-4 hover:text-ink hover:underline",
} as const;
export type ButtonVariant = keyof typeof BUTTON;

export function buttonClass(variant: ButtonVariant = "primary", className?: string): string {
  return cx(
    "inline-flex min-h-9 items-center justify-center gap-2 px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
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
  "block w-full border-0 bg-paper px-3 py-2 text-sm text-ink ring-1 ring-inset ring-line-strong placeholder:text-muted/60 focus:ring-2 focus:ring-inset focus:ring-ink focus:outline-none";

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-1.5 block text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="border-l-2 border-bad bg-bad-50 px-3 py-2 text-sm text-bad">
      {message}
    </p>
  );
}

export function FormSuccess({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return <p className="border-l-2 border-ok bg-ok-50 px-3 py-2 text-sm text-ok">{message}</p>;
}

export function EmptyState({ children, title }: { children?: ReactNode; title?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <EmptyIllustration />
      {title ? <p className="font-display text-lg text-ink">{title}</p> : null}
      {children ? <div className="max-w-md text-sm text-muted">{children}</div> : null}
    </div>
  );
}

/** An unexposed contact sheet: three empty, numbered frames on a film strip. */
export function EmptyIllustration({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 132 56" className={cx("h-14 w-32 text-line-strong", className)} aria-hidden fill="none" stroke="currentColor">
      <rect x="0.5" y="0.5" width="131" height="55" />
      {[6, 49].map((y) => (
        <g key={y}>
          {Array.from({ length: 11 }, (_, i) => (
            <rect key={i} x={5 + i * 12} y={y - 2} width="5" height="3" fill="currentColor" stroke="none" />
          ))}
        </g>
      ))}
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={8.5 + i * 40} y="11.5" width="35" height="33" />
          <text x={10 + i * 40} y="42" fontSize="6" fontFamily="monospace" fill="currentColor" stroke="none">
            {`${i + 12}A`}
          </text>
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
          <tr className="border-b border-ink">
            {head.map((h) => {
              const label = typeof h === "string" ? h : h.label;
              const right = typeof h !== "string" && h.align === "right";
              return (
                <th key={label} className={cx("label px-3 py-2 font-medium", right ? "text-right" : "text-left")}>
                  {label}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">{children}</tbody>
      </table>
    </div>
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cx("px-3 py-2.5 align-middle text-ink", className)} {...props} />;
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
    <Card className={cx("h-full", href && "transition-colors hover:border-ink")}>
      <p className="label">{label}</p>
      <p className="num mt-2 text-[1.75rem] leading-none font-medium text-ink">{value}</p>
      {note ? (
        <p className={cx("mt-2 text-xs", tone === "bad" ? "font-semibold text-bad" : tone === "warn" ? "font-semibold text-warn-700" : tone === "ok" ? "text-ok" : "text-muted")}>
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
