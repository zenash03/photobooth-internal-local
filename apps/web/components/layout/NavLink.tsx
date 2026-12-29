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
        "flex items-center gap-3 border-b-2 py-2 md:border-b-0 md:border-l-2 md:pl-3 text-sm whitespace-nowrap transition-colors",
        active
          ? "border-brand font-semibold text-brand-600"
          : "border-transparent text-ink hover:text-brand-600",
      )}
    >
      {icon ? <span className="hidden h-4 w-4 shrink-0 opacity-80 md:block">{icon}</span> : null}
      <span className="flex-1">{children}</span>
    </Link>
  );
}
