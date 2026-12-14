import "server-only";
import { getDb, type Prisma, type Severity } from "@snap2snap/database";
import { orgScope, type CurrentUser } from "./auth";

function scopeWhere(user: CurrentUser): Prisma.NotificationWhereInput {
  return orgScope(user);
}

async function readAt(user: CurrentUser): Promise<Date | null> {
  const row = await getDb().user.findUnique({ where: { id: user.id }, select: { notificationsReadAt: true } });
  return row?.notificationsReadAt ?? null;
}

export async function unreadCount(user: CurrentUser): Promise<number> {
  const since = await readAt(user);
  return getDb().notification.count({
    where: { ...scopeWhere(user), ...(since ? { createdAt: { gt: since } } : {}) },
  });
}

export async function listNotifications(
  user: CurrentUser,
  opts: { severity?: Severity | undefined; deviceId?: string | undefined; take?: number } = {},
) {
  const [items, since] = await Promise.all([
    getDb().notification.findMany({
      where: {
        ...scopeWhere(user),
        ...(opts.severity ? { severity: opts.severity } : {}),
        ...(opts.deviceId ? { deviceId: opts.deviceId } : {}),
      },
      include: { device: { select: { id: true, name: true } } },
      orderBy: { createdAt: "desc" },
      take: opts.take ?? 100,
    }),
    readAt(user),
  ]);
  return items.map((n) => ({ ...n, unread: !since || n.createdAt > since }));
}
