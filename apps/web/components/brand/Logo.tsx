import Link from "next/link";
import { cx } from "@/components/ui";

export function Wordmark({ href = "/", className, invert }: { href?: string; className?: string; invert?: boolean }) {
  return (
    <Link
      href={href}
      className={cx("inline-block font-display text-2xl leading-none font-semibold tracking-[-0.01em]", invert ? "text-paper" : "text-ink", className)}
      aria-label="MemoriAbadi Cloud home"
    >
      MemoriAbadi
    </Link>
  );
}
