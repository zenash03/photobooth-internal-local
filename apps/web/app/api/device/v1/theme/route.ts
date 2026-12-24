import { deviceJson } from "@/lib/server/device-api";
import { boothThemeResponse } from "@/lib/server/booth-themes";
import { authenticateLicensedDevice } from "@/lib/server/device-frames";

/**
 * The look this photobox shows (its own, else its business's default). `{ theme: null }` means
 * none is set: the booth keeps its built-in look. The booth compares `version` with its cache and
 * downloads `files` (fonts and pictures) when it changed. Only for a booth whose license is on.
 */
export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateLicensedDevice(request);
  if ("response" in auth) return auth.response;
  return deviceJson(await boothThemeResponse(auth.device));
}
