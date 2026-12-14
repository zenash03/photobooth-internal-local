import { getDb } from "@snap2snap/database";
import type { NotificationDraft } from "./rules";

export async function createNotifications(
  device: { id: string; organizationId: string },
  drafts: NotificationDraft[],
): Promise<void> {
  if (drafts.length === 0) return;
  await getDb().notification.createMany({
    data: drafts.map((d) => ({
      organizationId: device.organizationId,
      deviceId: device.id,
      type: d.type,
      severity: d.severity,
      title: d.title,
      body: d.body,
    })),
  });
}
