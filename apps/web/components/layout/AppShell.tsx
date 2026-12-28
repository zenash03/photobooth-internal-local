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
      <aside className="flex shrink-0 flex-col border-b border-ink bg-paper px-3 py-3 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:py-5">
        <div className="flex items-center justify-between md:block">
          <Wordmark href="/dashboard" className="px-1" />
          <form action={logoutAction} className="md:hidden">
            <button type="submit" className="text-sm font-medium text-muted">
              Sign out
            </button>
          </form>
        </div>
        {top ? <div className="mt-4 md:mt-6">{top}</div> : null}
        <nav className="-mx-1 mt-3 flex gap-px overflow-x-auto px-1 pb-1 md:mt-5 md:flex-1 md:flex-col md:overflow-y-auto">{nav}</nav>
        <div className="hidden border-t border-ink pt-3 md:block">
          {viewer.isPlatformAdmin ? (
            <Link href="/admin" className="mb-3 flex items-center gap-2 px-3 py-1.5 text-sm ring-1 ring-ink ring-inset hover:bg-ink hover:text-paper">
              <Icon name="shield" className="h-4 w-4" /> Platform admin
            </Link>
          ) : null}
          <p className="truncate px-1 text-sm font-medium text-ink">{viewer.name ?? viewer.email}</p>
          <p className="truncate px-1 font-mono text-[0.6875rem] text-muted">{viewer.email}</p>
          <form action={logoutAction} className="mt-2 px-1">
            <button type="submit" className="label hover:text-brand">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <AutoRefresh seconds={30} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        <div className="mx-auto max-w-[1280px]">{children}</div>
      </main>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-screen flex-1 bg-cream">
      <aside className="hidden w-60 border-r border-ink bg-paper md:block" />
      <main className="label flex-1 p-10">Developing…</main>
    </div>
  );
}
