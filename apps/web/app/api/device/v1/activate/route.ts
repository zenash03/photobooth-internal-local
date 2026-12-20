import {
  HEARTBEAT_INTERVAL_SECONDS,
  activateRequestSchema,
  type ActivateResponse,
} from "@memori-abadi/contracts";
import { hashLicenseKey } from "@memori-abadi/security";
import { activateLicense } from "@/lib/server/device-activate";
import { deviceError, deviceJson, parseBody } from "@/lib/server/device-api";
import { enforceRateLimit, rateLimitResponse, clientIp } from "@/lib/server/rate-limit";
import { licenseState } from "@/lib/server/licenses";

/**
 * Activate a license key on a booth PC. The first activation binds the license to the PC's
 * hardwareId; activating again from the same PC (reinstall) issues a new device token.
 */
export async function POST(request: Request): Promise<Response> {
  const limited = await enforceRateLimit({
    bucket: "device-activate",
    key: clientIp(request),
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");

  const parsed = await parseBody(request, activateRequestSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const keyHash = hashLicenseKey(input.licenseKey);
  if (!keyHash) return deviceError(404, "LICENSE_NOT_FOUND", "License key not recognised");

  const result = await activateLicense({
    keyHash,
    hardwareId: input.hardwareId,
    deviceName: input.deviceName,
    appVersion: input.appVersion,
    os: input.os,
  });

  if (!result.ok) {
    return deviceError(result.status, result.code, result.message);
  }

  const body: ActivateResponse = {
    deviceId: result.device.id,
    deviceToken: result.deviceToken,
    license: licenseState(result.license),
    lease: result.lease,
    leasePublicKey: result.leasePublicKey,
    heartbeatIntervalSeconds: HEARTBEAT_INTERVAL_SECONDS,
  };
  return deviceJson(body, 201);
}
