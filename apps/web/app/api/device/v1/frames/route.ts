import type { FramesResponse } from "@memori-abadi/contracts";
import { deviceJson } from "@/lib/server/device-api";
import { authenticateLicensedDevice } from "@/lib/server/device-frames";
import { framesForPhotobox, toDeviceFrame } from "@/lib/server/frames";

/**
 * Frames this photobox should show (its business's own, plus staff frames it can use and has on).
 * Only for a booth whose license is on and not expired. The booth compares `version` with its
 * cache and downloads `svgPath` / `previewPath` for frames that changed.
 */
export async function GET(request: Request): Promise<Response> {
  const auth = await authenticateLicensedDevice(request);
  if ("response" in auth) return auth.response;
  const frames = await framesForPhotobox(auth.device);
  const body: FramesResponse = { frames: frames.map(toDeviceFrame) };
  return deviceJson(body);
}
