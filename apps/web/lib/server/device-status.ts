import "server-only";
import type { DeviceHealth } from "@memori-abadi/contracts";
import { OFFLINE_AFTER_SECONDS } from "./config";

export type OnlineStatus = "online" | "offline" | "never";

export function onlineStatus(lastSeenAt: Date | null, now = new Date()): OnlineStatus {
  if (!lastSeenAt) return "never";
  return now.getTime() - lastSeenAt.getTime() <= OFFLINE_AFTER_SECONDS * 1000 ? "online" : "offline";
}

export function asHealth(value: unknown): DeviceHealth | null {
  return value && typeof value === "object" ? (value as DeviceHealth) : null;
}
