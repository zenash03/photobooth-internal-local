import {
  HEARTBEAT_INTERVAL_SECONDS,
  heartbeatRequestSchema,
  type HeartbeatResponse,
} from "@memori-abadi/contracts";
import { authenticateDevice, deviceError, deviceJson, parseBody } from "@/lib/server/device-api";
import { heartbeatLicenseView, issueLease } from "@/lib/server/licenses";
import { recordHeartbeat } from "@/lib/server/monitoring/heartbeat";
import { enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

/**
 * Called by the desktop app every HEARTBEAT_INTERVAL_SECONDS. Records health and returns the
 * current license state, so turning a license off takes effect within about a minute.
 */
export async function POST(request: Request): Promise<Response> {
  const device = await authenticateDevice(request);
  if (!device) return deviceError(401, "UNAUTHORIZED", "Unknown device token");

  const limited = await enforceRateLimit({
    bucket: "device-heartbeat",
    key: device.id,
    required: false,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");

  const parsed = await parseBody(request, heartbeatRequestSchema);
  if ("response" in parsed) return parsed.response;
  const { appVersion, health, hardwareId } = parsed.data;
  if (hardwareId && hardwareId !== device.hardwareId) {
    return deviceError(400, "BAD_REQUEST", "hardwareId does not match this device");
  }

  const now = new Date();
  const updated = await recordHeartbeat(device, { appVersion, health }, now);

  const view = heartbeatLicenseView(device.license, now);
  const body: HeartbeatResponse = {
    serverTime: now.toISOString(),
    license: view.license,
    lease: view.issueLease && device.license ? issueLease(device.license, updated, now) : null,
    heartbeatIntervalSeconds: HEARTBEAT_INTERVAL_SECONDS,
  };
  return deviceJson(body);
}
