import { completeGuestUploadRequestSchema } from "@memori-abadi/contracts";
import { deviceError, deviceJson } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { completeGuestUpload } from "@/lib/server/guest-photos/service";

type RouteContext = { params: Promise<{ sessionId: string; uploadId: string }> };

/**
 * Finalize an upload after the booth PUT to the presigned URL.
 * Cloud verifies the object via HEAD + server-side SHA-256 before creating SessionPhoto.
 */
export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  let boothSessionId: string | undefined;
  const text = await request.text();
  if (text.trim()) {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return deviceError(400, "BAD_REQUEST", "Body must be JSON");
    }
    const parsed = completeGuestUploadRequestSchema.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const where = issue?.path.join(".") || "body";
      return deviceError(400, "BAD_REQUEST", `${where}: ${issue?.message ?? "invalid"}`);
    }
    boothSessionId = parsed.data.boothSessionId;
  }

  const { sessionId, uploadId } = await context.params;
  try {
    const result = await completeGuestUpload(auth.device, sessionId, uploadId, boothSessionId);
    return deviceJson(result);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
