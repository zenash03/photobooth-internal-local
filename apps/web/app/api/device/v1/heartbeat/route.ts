import {
  HEARTBEAT_INTERVAL_SECONDS,
  heartbeatRequestSchema,
  type HeartbeatResponse,
} from "@snap2snap/contracts";
import { getDb } from "@snap2snap/database";
import { authenticateDevice, deviceError, deviceJson, parseBody } from "@/lib/server/device-api";
import { issueLease, licenseState } from "@/lib/server/licenses";

/**
 * Called by the desktop app every HEARTBEAT_INTERVAL_SECONDS. Records health and returns the
 * current license state, so turning a license off takes effect within about a minute.
 */
export async function POST(request: Request): Promise<Response> {
  const device = await authenticateDevice(request);
  if (!device) return deviceError(401, "UNAUTHORIZED", "Unknown device token");
  if (!device.license) {
    return deviceError(401, "DEVICE_UNBOUND", "This PC is no longer bound to a license. Activate again.");
  }

  const parsed = await parseBody(request, heartbeatRequestSchema);
  if ("response" in parsed) return parsed.response;
  const { appVersion, health } = parsed.data;

  const now = new Date();
  const updated = await getDb().device.update({
    where: { id: device.id },
    data: {
      lastSeenAt: now,
      ...(appVersion ? { appVersion } : {}),
      ...(health ? { lastHealth: health } : {}),
    },
  });

  const state = licenseState(device.license, now);
  const body: HeartbeatResponse = {
    serverTime: now.toISOString(),
    license: state,
    lease: state.status === "active" ? issueLease(device.license, updated, now) : null,
    heartbeatIntervalSeconds: HEARTBEAT_INTERVAL_SECONDS,
  };
  return deviceJson(body);
}
