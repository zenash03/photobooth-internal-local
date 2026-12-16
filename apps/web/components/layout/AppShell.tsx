import type { ReactNode } from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Wordmark } from "@/components/brand/Logo";
import { Icon } from "@/components/layout/icons";
import type { Viewer } from "@/lib/server/tenant";

/** Sidebar + content. `top` sits under the logo (tenant switcher), `nav` is the menu. */
export function AppShell({ top, nav, viewer, children }: { top?: ReactNode; nav: ReactNode; viewer: Viewer; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-cream md:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-line bg-white/70 px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:border-r md:border-b-0 md:py-6">
        <div className="flex items-center justify-between md:block">
          <Wordmark href="/dashboard" className="px-1" />
          <form action={logoutAction} className="md:hidden">
            <button type="submit" className="text-sm font-medium text-muted">
              Sign out
            </button>
          </form>
        </div>
        {top ? <div className="mt-4 md:mt-6">{top}</div> : null}
        <nav className="-mx-1 mt-3 flex gap-1 overflow-x-auto px-1 pb-1 md:mt-5 md:flex-1 md:flex-col md:overflow-visible">{nav}</nav>
        <div className="hidden border-t border-line pt-4 md:block">
          {viewer.isPlatformAdmin ? (
            <Link href="/admin" className="mb-3 flex items-center gap-2 rounded-xl bg-ink px-3 py-2 text-sm font-medium text-white hover:bg-ink/90">
              <Icon name="shield" className="h-4 w-4" /> Platform admin
            </Link>
          ) : null}
          <p className="truncate px-1 text-sm font-semibold text-ink">{viewer.name ?? viewer.email}</p>
          <p className="truncate px-1 text-xs text-muted">{viewer.email}</p>
          <form action={logoutAction} className="mt-2 px-1">
            <button type="submit" className="text-xs font-semibold text-muted hover:text-brand-600">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <AutoRefresh seconds={30} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-8">{children}</main>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-screen flex-1 bg-cream">
      <aside className="hidden w-64 border-r border-line bg-white/70 md:block" />
      <main className="flex-1 p-10 text-sm text-muted">Loading…</main>
    </div>
  );
}
