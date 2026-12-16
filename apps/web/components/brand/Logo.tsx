import Link from "next/link";
import { cx } from "@/components/ui";

/** The Photobox camera mark (same artwork as the desktop app's logo.svg). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" className={cx("h-8 w-9", className)} aria-hidden>
      <rect x="2" y="10" width="60" height="44" rx="12" fill="#E4572E" />
      <rect x="18" y="2" width="24" height="12" rx="4" fill="#E4572E" />
      <circle cx="32" cy="32" r="14" fill="#FFF8F0" />
      <circle cx="32" cy="32" r="7" fill="#E4572E" />
    </svg>
  );
}

export function Wordmark({ href = "/", className, invert }: { href?: string; className?: string; invert?: boolean }) {
  return (
    <Link href={href} className={cx("inline-flex items-center gap-2.5", className)} aria-label="MemoriAbadi Cloud home">
      <LogoMark />
      <span className={cx("font-display text-lg leading-none font-bold", invert ? "text-white" : "text-ink")}>
        MemoriAbadi <span className="text-brand">Cloud</span>
      </span>
    </Link>
  );
}
