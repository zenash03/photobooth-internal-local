import type { DeviceHealth } from "@memori-abadi/contracts";
import { getPrisma, type Photobox } from "@memori-abadi/database";
import { createNotifications } from "./notify";
import { evaluateHealth, formatDuration, shouldSample, type NotificationDraft } from "./rules";

function asHealth(value: unknown): DeviceHealth | null {
  return value && typeof value === "object" ? (value as DeviceHealth) : null;
}

/**
 * Record a heartbeat: mark the booth online (raising "back online" if it was offline), keep the
 * latest health, store a downsampled history sample, and raise notifications for hardware changes.
 */
export async function recordHeartbeat(
  device: Photobox,
  input: { appVersion?: string | undefined; health?: DeviceHealth | undefined },
  now = new Date(),
): Promise<Photobox> {
  const db = getPrisma();
  const drafts: NotificationDraft[] = [];

  // Flip OFFLINE -> ONLINE exactly once, even if two heartbeats race.
  if (device.connectionState === "OFFLINE") {
    const flipped = await db.photobox.updateMany({
      where: { id: device.id, connectionState: "OFFLINE" },
      data: { connectionState: "ONLINE", connectionChangedAt: now },
    });
    if (flipped.count === 1) {
      const since = device.connectionChangedAt ?? device.lastSeenAt;
      drafts.push({
        type: "device.online",
        severity: "INFO",
        title: `${device.name} is back online`,
        body: since ? `It was offline for ${formatDuration(now.getTime() - since.getTime())}.` : null,
      });
    }
  }

  if (input.health) {
    drafts.push(...evaluateHealth(device.name, asHealth(device.lastHealth), input.health));
  }

  const updated = await db.photobox.update({
    where: { id: device.id },
    data: {
      lastSeenAt: now,
      ...(input.appVersion ? { appVersion: input.appVersion } : {}),
      ...(input.health ? { lastHealth: input.health } : {}),
    },
  });

  // Sample even without health data: samples also drive the availability history.
  {
    const last = await db.healthSample.findFirst({
      where: { photoboxId: device.id },
      orderBy: { recordedAt: "desc" },
      select: { recordedAt: true, cameraState: true, printerState: true },
    });
    if (shouldSample(last, input.health, now)) {
      const h: DeviceHealth = input.health ?? {};
      await db.healthSample.create({
        data: {
          photoboxId: device.id,
          recordedAt: now,
          cameraState: h.camera?.state ?? null,
          printerState: h.printer?.state ?? null,
          mediaRemaining: h.printer?.mediaRemaining ?? null,
          diskFreeBytes: h.disk ? BigInt(Math.round(h.disk.freeBytes)) : null,
          cpuPercent: h.cpuPercent ?? null,
          memoryUsedPct: h.memory && h.memory.totalBytes > 0 ? (h.memory.usedBytes / h.memory.totalBytes) * 100 : null,
          appVersion: input.appVersion ?? updated.appVersion,
          ...(input.health ? { health: input.health } : {}),
        },
      });
    }
  }

  await createNotifications(device, drafts);
  return updated;
}
