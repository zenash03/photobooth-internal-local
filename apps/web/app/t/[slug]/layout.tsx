import { Suspense, type ReactNode } from "react";
import { AppShell, ShellSkeleton } from "@/components/layout/AppShell";
import { Icon } from "@/components/layout/icons";
import { NavLink } from "@/components/layout/NavLink";
import { TenantSwitcher } from "@/components/layout/TenantSwitcher";
import { unreadCount } from "@/lib/server/notifications";
import { canManage, requireTenant, roleLabel } from "@/lib/server/tenant";

/** Auth + cookies: this shell cannot be an instant static segment. Pages still stream via loading.tsx. */
export const instant = false;

export default function TenantLayout({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <TenantShell params={params}>{children}</TenantShell>
    </Suspense>
  );
}

async function TenantShell({ children, params }: { children: ReactNode; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  const unread = await unreadCount(ctx);
  const base = `/t/${slug}`;
  const tenants = ctx.viewer.tenants.some((t) => t.id === ctx.tenant.id) ? ctx.viewer.tenants : [ctx.tenant, ...ctx.viewer.tenants];
  return (
    <AppShell
      viewer={ctx.viewer}
      top={
        <TenantSwitcher
          current={ctx.tenant}
          tenants={tenants}
          roleLabel={roleLabel(ctx.role)}
          canCreateTenant={ctx.viewer.isPlatformAdmin}
        />
      }
      nav={
        <>
          <NavLink href={base} exact icon={<Icon name="home" />}>
            Dashboard
          </NavLink>
          <NavLink href={`${base}/monitoring`} icon={<Icon name="pulse" />}>
            Monitoring
          </NavLink>
          <NavLink href={`${base}/photoboxes`} icon={<Icon name="booth" />}>
            Photoboxes
          </NavLink>
          <NavLink href={`${base}/frames`} icon={<Icon name="frame" />}>
            Frames
          </NavLink>
          {canManage(ctx.role) ? (
            <>
              <NavLink href={`${base}/booth-look`} icon={<Icon name="palette" />}>
                Booth look
              </NavLink>
              <NavLink href={`${base}/events`} icon={<Icon name="calendar" />}>
                Events
              </NavLink>
            </>
          ) : null}
          <NavLink href={`${base}/revenue`} icon={<Icon name="wallet" />}>
            Revenue
          </NavLink>
          <NavLink href={`${base}/vouchers`} icon={<Icon name="ticket" />}>
            Vouchers
          </NavLink>
          <NavLink href={`${base}/notifications`} icon={<Icon name="bell" />}>
            <span className="flex items-center justify-between gap-2">
              Notifications
              {unread > 0 ? (
                <span className="rounded-sm bg-brand px-1.5 text-xs leading-5 font-semibold text-white" aria-label={`${unread} unread`}>
                  {unread > 99 ? "99+" : unread}
                </span>
              ) : null}
            </span>
          </NavLink>
          <NavLink href={`${base}/logs`} icon={<Icon name="logs" />}>
            Logs
          </NavLink>
          <NavLink href={`${base}/licenses`} icon={<Icon name="key" />}>
            Licenses
          </NavLink>
          <NavLink href={`${base}/download`} icon={<Icon name="download" />}>
            Download app
          </NavLink>
          {canManage(ctx.role) ? (
            <NavLink href={`${base}/settings`} icon={<Icon name="settings" />}>
              Settings
            </NavLink>
          ) : null}
        </>
      }
    >
      {/* Keep page data in its own boundary so a failed Flight refresh cannot tear down the shell (and AutoRefresh). */}
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>{children}</Suspense>
    </AppShell>
  );
}
