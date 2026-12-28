"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cx } from "@/components/ui";

export function NavLink({ href, children, exact, icon }: { href: string; children: ReactNode; exact?: boolean; icon?: ReactNode }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      {...(active ? { prefetch: false as const } : {})}
      {...(active ? { "aria-current": "page" as const } : {})}
      className={cx(
        "relative flex items-center gap-3 px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
        active
          ? "bg-ink font-medium text-paper before:absolute before:inset-y-0 before:left-0 before:w-[3px] before:bg-brand"
          : "text-ink/75 hover:bg-cream-200 hover:text-ink",
      )}
    >
      {icon ? <span className="h-4 w-4 shrink-0 opacity-80">{icon}</span> : null}
      <span className="flex-1">{children}</span>
    </Link>
  );
}
