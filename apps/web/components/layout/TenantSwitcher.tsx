"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

type Tenant = { id: string; name: string; slug: string };

/** Current business + menu to switch to another one (staff may also open the add-business flow). */
export function TenantSwitcher({
  current,
  tenants,
  roleLabel,
  canCreateTenant = false,
}: {
  current: Tenant;
  tenants: Tenant[];
  roleLabel: string;
  canCreateTenant?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const initials = current.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex w-full items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-left shadow-[var(--shadow-card)] hover:bg-cream"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-50 font-display text-sm font-bold text-accent-600">{initials}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-ink">{current.name}</span>
          <span className="block text-xs text-muted">{roleLabel}</span>
        </span>
        <svg viewBox="0 0 20 20" className={cx("h-4 w-4 text-muted transition-transform", open && "rotate-180")} aria-hidden>
          <path d="M5 8l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {open ? (
        <div role="menu" className="absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-xl border border-line bg-white py-1 shadow-[var(--shadow-lift)]">
          <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">Your businesses</p>
          {tenants.map((t) => (
            <Link
              key={t.id}
              role="menuitem"
              href={`/t/${t.slug}`}
              onClick={() => setOpen(false)}
              className={cx("block truncate px-3 py-2 text-sm hover:bg-cream", t.id === current.id ? "font-semibold text-brand-600" : "text-ink")}
            >
              {t.name}
            </Link>
          ))}
          {canCreateTenant ? (
            <>
              <div className="my-1 border-t border-line" />
              <Link role="menuitem" href="/onboarding" onClick={() => setOpen(false)} className="block px-3 py-2 text-sm font-medium text-ink hover:bg-cream">
                + Add a business
              </Link>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
