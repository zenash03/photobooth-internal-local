import { authorizeGuestUploadRequestSchema } from "@memori-abadi/contracts";
import { deviceJson, parseBody } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { authorizeGuestUpload } from "@/lib/server/guest-photos/service";

type RouteContext = { params: Promise<{ sessionId: string }> };

/** Request a presigned PUT URL for one guest photo. Object keys are server-generated. */
export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  const parsed = await parseBody(request, authorizeGuestUploadRequestSchema);
  if ("response" in parsed) return parsed.response;

  const { sessionId } = await context.params;
  try {
    const upload = await authorizeGuestUpload(auth.device, sessionId, parsed.data);
    return deviceJson(upload, 201);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
