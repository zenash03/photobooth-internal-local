import { getPrisma } from "@memori-abadi/database";
import type { NotificationDraft } from "./rules";

export async function createNotifications(
  device: { id: string; organizationId: string },
  drafts: NotificationDraft[],
): Promise<void> {
  if (drafts.length === 0) return;
  await getPrisma().notification.createMany({
    data: drafts.map((d) => ({
      organizationId: device.organizationId,
      photoboxId: device.id,
      type: d.type,
      severity: d.severity,
      title: d.title,
      body: d.body,
    })),
  });
}

/**
 * Create notifications, folding repeats: if a notification with the same dedupeKey was created for
 * this device less than THROTTLE_MS ago, add to its count instead of creating a new one.
 */
export async function createThrottledNotifications(
  device: { id: string; organizationId: string },
  drafts: Array<NotificationDraft & { dedupeKey: string; count: number }>,
  throttleMs: number,
  now = new Date(),
): Promise<void> {
  const db = getPrisma();
  for (const d of drafts) {
    const recent = await db.notification.findFirst({
      where: { photoboxId: device.id, dedupeKey: d.dedupeKey, createdAt: { gte: new Date(now.getTime() - throttleMs) } },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    if (recent) {
      await db.notification.update({
        where: { id: recent.id },
        data: { occurrences: { increment: d.count }, lastOccurredAt: now, body: d.body },
      });
    } else {
      await db.notification.create({
        data: {
          organizationId: device.organizationId,
          photoboxId: device.id,
          type: d.type,
          severity: d.severity,
          title: d.title,
          body: d.body,
          dedupeKey: d.dedupeKey,
          occurrences: d.count,
          lastOccurredAt: now,
        },
      });
    }
  }
}
