import { completeGuestSessionRequestSchema } from "@memori-abadi/contracts";
import { deviceError, deviceJson } from "@/lib/server/device-api";
import {
  deviceGuestPhotoAuth,
  enforceGuestUploadRateLimit,
  mapGuestPhotoRouteError,
} from "@/lib/server/guest-photos/device-routes";
import { finishGuestSession } from "@/lib/server/guest-photos/service";

type RouteContext = { params: Promise<{ sessionId: string }> };

async function parseOptionalJsonBody(request: Request): Promise<{ data: unknown } | { response: Response }> {
  const text = await request.text();
  if (!text.trim()) return { data: {} };
  try {
    return { data: JSON.parse(text) };
  } catch {
    return { response: deviceError(400, "BAD_REQUEST", "Body must be JSON") };
  }
}

/** Mark a guest session COMPLETED when required verified photos are present. */
export async function POST(request: Request, context: RouteContext): Promise<Response> {
  const auth = await deviceGuestPhotoAuth(request);
  if ("response" in auth) return auth.response;

  const limited = await enforceGuestUploadRateLimit(request, auth.device.id);
  if (limited) return limited;

  const raw = await parseOptionalJsonBody(request);
  if ("response" in raw) return raw.response;
  const parsed = completeGuestSessionRequestSchema.safeParse(raw.data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const where = issue?.path.join(".") || "body";
    return deviceError(400, "BAD_REQUEST", `${where}: ${issue?.message ?? "invalid"}`);
  }

  const { sessionId } = await context.params;
  try {
    const session = await finishGuestSession(auth.device, sessionId, parsed.data);
    return deviceJson(session);
  } catch (err) {
    return mapGuestPhotoRouteError(err);
  }
}
