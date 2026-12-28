import Link from "next/link";
import { cx } from "@/components/ui";

/** The mark: a three-frame photo strip with a red safelight dot. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 40" className={cx("h-8 w-4", className)} aria-hidden>
      <rect x="0.75" y="0.75" width="18.5" height="38.5" fill="#161513" />
      {[3, 15, 27].map((y) => (
        <rect key={y} x="3.5" y={y} width="13" height="10" fill="#fbfaf6" />
      ))}
      <circle cx="13.5" cy="6" r="1.6" fill="#c4361f" />
    </svg>
  );
}

export function Wordmark({ href = "/", className, invert }: { href?: string; className?: string; invert?: boolean }) {
  return (
    <Link href={href} className={cx("inline-flex items-center gap-2.5", className)} aria-label="MemoriAbadi Cloud home">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className={cx("font-display text-[1.2rem] font-semibold tracking-[-0.01em]", invert ? "text-paper" : "text-ink")}>MemoriAbadi</span>
        <span className={cx("mt-1 font-mono text-[0.625rem] tracking-[0.16em] uppercase", invert ? "text-paper/70" : "text-muted")}>Cloud · photo lab</span>
      </span>
    </Link>
  );
}
