import "server-only";
import { getPrisma, type Severity } from "@memori-abadi/database";
import type { TenantContext } from "./tenant";

/** Read marker of this member; platform admins viewing a tenant have none (nothing shows as unread). */
async function readAt(ctx: TenantContext): Promise<Date | null | "none"> {
  if (ctx.role === "PLATFORM") return "none";
  const row = await getPrisma().organizationMember.findUnique({
    where: { userId_organizationId: { userId: ctx.viewer.id, organizationId: ctx.tenant.id } },
    select: { notificationsReadAt: true, createdAt: true },
  });
  return row?.notificationsReadAt ?? row?.createdAt ?? null;
}

export async function unreadCount(ctx: TenantContext): Promise<number> {
  const since = await readAt(ctx);
  if (since === "none") return 0;
  return getPrisma().notification.count({
    where: { organizationId: ctx.tenant.id, ...(since ? { createdAt: { gt: since } } : {}) },
  });
}

export async function listNotifications(
  ctx: TenantContext,
  opts: { severity?: Severity | undefined; photoboxId?: string | undefined; take?: number } = {},
) {
  const [items, since] = await Promise.all([
    getPrisma().notification.findMany({
      where: {
        organizationId: ctx.tenant.id,
        ...(opts.severity ? { severity: opts.severity } : {}),
        ...(opts.photoboxId ? { photoboxId: opts.photoboxId } : {}),
      },
      include: { photobox: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: opts.take ?? 100,
    }),
    readAt(ctx),
  ]);
  return items.map((n) => ({ ...n, unread: since !== "none" && (!since || n.createdAt > since) }));
}
