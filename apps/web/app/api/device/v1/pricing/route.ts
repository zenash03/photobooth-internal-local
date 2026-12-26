import { deviceError, deviceJson } from "@/lib/server/device-api";
import { deviceWithOrg, licenseBlock } from "@/lib/server/payments/device-routes";
import { pricingErrorResponse, getDevicePricing } from "@/lib/server/pricing/service";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

/** Current capture/print prices for the authenticated photobox. */
export async function GET(request: Request): Promise<Response> {
  const auth = await deviceWithOrg(request);
  if ("response" in auth) return auth.response;
  const blocked = licenseBlock(auth.device.license);
  if (blocked) return blocked;

  const limited = await enforceRateLimit({
    bucket: "device-pricing",
    key: `${auth.device.id}:${clientIp(request)}`,
    required: true,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "device");

  try {
    return deviceJson(await getDevicePricing({ id: auth.device.id, organizationId: auth.device.organizationId }));
  } catch (err) {
    const mapped = pricingErrorResponse(err);
    if (mapped) return deviceError(mapped.status, mapped.code, mapped.message);
    console.error("[pricing] unexpected error", err instanceof Error ? err.message : err);
    return deviceError(500, "SERVER_MISCONFIGURED", "Unexpected server error");
  }
}
