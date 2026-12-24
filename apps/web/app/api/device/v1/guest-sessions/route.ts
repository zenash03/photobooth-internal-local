import { createGuestSessionRequestSchema } from "@memori-abadi/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { ensureGuestSession } from "@/lib/server/guest-photos/service";

/** Create or retrieve a guest session for this photobox (idempotent on boothSessionId). */
export async function POST(request: Request): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  const parsed = await parseBody(request, createGuestSessionRequestSchema);
  if ("response" in parsed) return parsed.response;

  try {
    const session = await ensureGuestSession(auth.device, parsed.data);
    return deviceJson(session, 200);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
