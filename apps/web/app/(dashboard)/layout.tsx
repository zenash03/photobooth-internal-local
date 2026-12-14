import { Suspense, type ReactNode } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { NavLink } from "@/components/layout/NavLink";
import { logout } from "@/features/auth/actions";
import { requireUser } from "@/lib/server/auth";
import { unreadCount } from "@/lib/server/notifications";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-1 bg-zinc-50">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-zinc-200 bg-white px-4 py-6 md:flex">
        <p className="px-3 text-xs font-semibold tracking-widest text-zinc-500 uppercase">Snap2Snap Cloud</p>
        <Suspense fallback={<div className="mt-8 flex-1" />}>
          <Navigation />
        </Suspense>
      </aside>
      <AutoRefresh seconds={30} />
      <main className="min-w-0 flex-1 px-6 py-8 lg:px-10">
        <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>{children}</Suspense>
      </main>
    </div>
  );
}

async function Navigation() {
  const user = await requireUser();
  const isAdmin = user.role === "ADMIN";
  const unread = await unreadCount(user);
  return (
    <>
      <nav className="mt-8 flex-1 space-y-1">
        <NavLink href="/dashboard">Overview</NavLink>
        <NavLink href="/notifications">
          <span className="flex items-center justify-between">
            Notifications
            {unread > 0 ? (
              <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white" aria-label={`${unread} unread`}>
                {unread > 99 ? "99+" : unread}
              </span>
            ) : null}
          </span>
        </NavLink>
        <NavLink href="/booths">Booths</NavLink>
        <NavLink href="/payments">Payments</NavLink>
        <NavLink href="/logs">Logs</NavLink>
        <NavLink href="/licenses">Licenses</NavLink>
        {isAdmin ? <NavLink href="/owners">Owners</NavLink> : <NavLink href="/settings">Settings</NavLink>}
      </nav>
      <div className="border-t border-zinc-200 px-3 pt-4">
        <p className="truncate text-sm font-medium text-zinc-900">{user.name}</p>
        <p className="truncate text-xs text-zinc-500">{isAdmin ? "Admin" : user.organizationName}</p>
        <form action={logout} className="mt-3">
          <button type="submit" className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}
