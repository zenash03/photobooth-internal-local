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
        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
        active ? "bg-brand text-white shadow-sm" : "text-muted hover:bg-cream-200 hover:text-ink",
      )}
    >
      {icon ? <span className="h-[18px] w-[18px] shrink-0">{icon}</span> : null}
      <span className="flex-1">{children}</span>
    </Link>
  );
}
