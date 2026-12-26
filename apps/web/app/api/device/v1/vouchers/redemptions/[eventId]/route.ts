import { deviceJson } from "@/lib/server/device-api";
import { deviceVoucherAuth, enforceVoucherRateLimit, mapVoucherRouteError } from "@/lib/server/vouchers/device-routes";
import { getRedemptionResult } from "@/lib/server/vouchers/service";

/** Synchronization result for one booth-generated redemption event. */
export async function GET(request: Request, ctx: { params: Promise<{ eventId: string }> }): Promise<Response> {
  const auth = await deviceVoucherAuth(request);
  if ("response" in auth) return auth.response;
  const limited = await enforceVoucherRateLimit(request, auth.device.id);
  if (limited) return limited;
  const { eventId } = await ctx.params;
  try {
    return deviceJson(await getRedemptionResult(auth.device, eventId));
  } catch (err) {
    return mapVoucherRouteError(err);
  }
}
