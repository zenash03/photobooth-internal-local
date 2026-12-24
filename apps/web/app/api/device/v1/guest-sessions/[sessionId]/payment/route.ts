import { attachGuestSessionPaymentRequestSchema } from "@memori-abadi/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { linkGuestSessionPayment } from "@/lib/server/guest-photos/service";

type RouteContext = { params: Promise<{ sessionId: string }> };

/** Attach an existing photobox payment to a guest session. */
export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  const parsed = await parseBody(request, attachGuestSessionPaymentRequestSchema);
  if ("response" in parsed) return parsed.response;

  const { sessionId } = await context.params;
  try {
    const session = await linkGuestSessionPayment(auth.device, sessionId, parsed.data.paymentId);
    return deviceJson(session);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
