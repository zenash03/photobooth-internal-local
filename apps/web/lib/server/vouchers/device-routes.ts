import { deviceError } from "@/lib/server/device-api";
import { deviceWithOrg, licenseBlock } from "@/lib/server/payments/device-routes";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";
import { voucherErrorResponse } from "./service";
import type { DeviceVoucherContext } from "./service";

export async function deviceVoucherAuth(
  request: Request,
): Promise<{ device: DeviceVoucherContext } | { response: Response }> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth;
  const blocked = licenseBlock(auth.device.license);
  if (blocked) return { response: blocked };
  return { device: { id: auth.device.id, organizationId: auth.device.organizationId } };
}

export async function enforceVoucherRateLimit(request: Request, deviceId: string): Promise<Response | null> {
  const limited = await enforceRateLimit({
    bucket: "device-voucher",
    key: `${deviceId}:${clientIp(request)}`,
    required: true,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");
  return null;
}

export function mapVoucherRouteError(err: unknown): Response {
  const mapped = voucherErrorResponse(err);
  if (mapped) return deviceError(mapped.status, mapped.code, mapped.message);
  console.error("[vouchers] unexpected error", err instanceof Error ? err.message : err);
  return deviceError(500, "SERVER_MISCONFIGURED", "Unexpected server error");
}
