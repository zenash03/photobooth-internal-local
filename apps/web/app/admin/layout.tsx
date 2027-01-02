import { Suspense, type ReactNode } from "react";
import { AppShell, ShellSkeleton } from "@/components/layout/AppShell";
import { Icon } from "@/components/layout/icons";
import { NavLink } from "@/components/layout/NavLink";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const maxDuration = 10;

/** Platform admin shell reads the session; it cannot be an instant static segment. */
export const instant = false;

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

async function AdminShell({ children }: { children: ReactNode }) {
  const viewer = await requirePlatformAdmin();
  return (
    <AppShell
      viewer={viewer}
      top={
        <div className="rounded-md bg-slate px-3 py-2.5 text-paper">
          <p className="font-display text-base">Platform admin</p>
        </div>
      }
      nav={
        <>
          <NavLink href="/admin" exact icon={<Icon name="shield" />}>
            Overview
          </NavLink>
          <NavLink href="/admin/leads" icon={<Icon name="users" />}>
            New partners
          </NavLink>
          <NavLink href="/admin/frames" icon={<Icon name="frame" />}>
            Frames
          </NavLink>
          {viewer.tenants.map((t) => (
            <NavLink key={t.id} href={`/t/${t.slug}`} icon={<Icon name="users" />}>
              {t.name}
            </NavLink>
          ))}
        </>
      }
    >
      {/* Keep page data in its own boundary so a failed Flight refresh cannot tear down the shell (and AutoRefresh). */}
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
    </AppShell>
  );
}
