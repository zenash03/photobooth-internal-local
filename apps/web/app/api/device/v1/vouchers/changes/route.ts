import { voucherSyncQuerySchema } from "@memori-abadi/contracts";
import { deviceError, deviceJson } from "@/lib/server/device-api";
import { deviceVoucherAuth, enforceVoucherRateLimit, mapVoucherRouteError } from "@/lib/server/vouchers/device-routes";
import { fetchVoucherChanges } from "@/lib/server/vouchers/service";

/** Incremental voucher inventory changes for the authenticated photobox. */
export async function GET(request: Request): Promise<Response> {
  const auth = await deviceVoucherAuth(request);
  if ("response" in auth) return auth.response;
  const limited = await enforceVoucherRateLimit(request, auth.device.id);
  if (limited) return limited;

  const url = new URL(request.url);
  const parsed = voucherSyncQuerySchema.safeParse({
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: url.searchParams.get("limit") ?? undefined,
  });
  if (!parsed.success) return deviceError(400, "BAD_REQUEST", "Invalid cursor or limit");

  try {
    return deviceJson(await fetchVoucherChanges(auth.device, parsed.data));
  } catch (err) {
    return mapVoucherRouteError(err);
  }
}
