import { deviceJson } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { getGuestSessionStatus } from "@/lib/server/guest-photos/service";

type RouteContext = { params: Promise<{ sessionId: string }> };

/** Upload status for a guest session owned by this photobox. */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  const { sessionId } = await context.params;
  try {
    const session = await getGuestSessionStatus(auth.device, sessionId);
    return deviceJson(session);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
