import { voucherRedemptionRequestSchema } from "@memori-abadi/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import { deviceVoucherAuth, enforceVoucherRateLimit, mapVoucherRouteError } from "@/lib/server/vouchers/device-routes";
import { redeemVoucher } from "@/lib/server/vouchers/service";

/** Confirm a booth redemption. Idempotent on `eventId`. */
export async function POST(request: Request): Promise<Response> {
  const auth = await deviceVoucherAuth(request);
  if ("response" in auth) return auth.response;
  const limited = await enforceVoucherRateLimit(request, auth.device.id);
  if (limited) return limited;

  const parsed = await parseBody(request, voucherRedemptionRequestSchema);
  if ("response" in parsed) return parsed.response;

  try {
    return deviceJson(await redeemVoucher(auth.device, parsed.data), 201);
  } catch (err) {
    return mapVoucherRouteError(err);
  }
}
