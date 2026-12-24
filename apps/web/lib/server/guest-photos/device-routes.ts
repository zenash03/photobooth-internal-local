import "server-only";
import { deviceError } from "@/lib/server/device-api";
import { deviceWithOrg, licenseBlock } from "@/lib/server/payments/device-routes";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";
import type { DeviceContext } from "./service";
import { guestPhotoErrorResponse } from "./service";

export async function deviceGuestPhotoAuth(
  request: Request,
): Promise<{ device: DeviceContext } | { response: Response }> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth;
  const blocked = licenseBlock(auth.device.license);
  if (blocked) return { response: blocked };
  return { device: auth.device };
}

export async function enforceGuestUploadRateLimit(request: Request, deviceId: string): Promise<Response | null> {
  const limited = await enforceRateLimit({
    bucket: "device-upload",
    key: `${deviceId}:${clientIp(request)}`,
    required: true,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");
  return null;
}

export function mapGuestPhotoRouteError(err: unknown): Response {
  const mapped = guestPhotoErrorResponse(err);
  if (mapped) return mapped;
  console.error("[guest-photos] unexpected error", err instanceof Error ? err.message : err);
  return deviceError(500, "SERVER_MISCONFIGURED", "Unexpected server error");
}
