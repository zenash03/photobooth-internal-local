import type { ReactNode } from "react";
import Link from "next/link";
import { logoutAction } from "@/app/actions/auth";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Art } from "@/components/Art";
import { Wordmark } from "@/components/brand/Logo";
import { Icon } from "@/components/layout/icons";
import type { Viewer } from "@/lib/server/tenant";

/** Sidebar + content. `top` sits under the logo (tenant switcher), `nav` is the menu. */
export function AppShell({ top, nav, viewer, children }: { top?: ReactNode; nav: ReactNode; viewer: Viewer; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 flex-col bg-cream md:flex-row">
      <aside className="flex shrink-0 flex-col border-b border-line px-4 py-4 md:sticky md:top-0 md:h-screen md:w-60 md:border-r md:border-b-0 md:px-5 md:py-7">
        <div className="flex items-center justify-between md:block">
          <Wordmark href="/dashboard" />
          <form action={logoutAction} className="md:hidden">
            <button type="submit" className="text-sm font-medium text-muted">
              Sign out
            </button>
          </form>
        </div>
        {top ? <div className="mt-4 md:mt-6">{top}</div> : null}
        <nav className="mt-3 flex gap-x-5 overflow-x-auto md:mt-6 md:flex-1 md:flex-col md:overflow-y-auto">
          {nav}
          <Art name="sprig" className="mt-auto -ml-3 hidden h-auto w-40 shrink-0 pt-6 md:[@media(min-height:960px)]:block" />
        </nav>
        <div className="hidden border-t border-line pt-4 md:block">
          {viewer.isPlatformAdmin ? (
            <Link href="/admin" className="mb-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ring-1 ring-ink ring-inset hover:bg-ink hover:text-paper">
              <Icon name="shield" className="h-4 w-4" /> Platform admin
            </Link>
          ) : null}
          <p className="truncate text-sm font-medium text-ink">{viewer.name ?? viewer.email}</p>
          <p className="truncate text-xs text-muted">{viewer.email}</p>
          <form action={logoutAction} className="mt-2">
            <button type="submit" className="text-sm text-muted underline-offset-4 hover:text-brand-600 hover:underline">
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <AutoRefresh seconds={30} />
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-12 lg:py-10">
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-screen flex-1 bg-cream">
      <aside className="hidden w-60 border-r border-line md:block" />
      <main className="flex-1 p-10 text-sm text-muted">Loading…</main>
    </div>
  );
}
