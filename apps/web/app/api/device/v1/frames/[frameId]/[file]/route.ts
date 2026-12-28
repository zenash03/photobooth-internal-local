import { getPrisma } from "@memori-abadi/database";
import { deviceError } from "@/lib/server/device-api";
import { authenticateLicensedDevice } from "@/lib/server/device-frames";
import { framesAvailableTo, framesForPhotobox, frameSvg } from "@/lib/server/frames";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** strip.svg (the desktop template), strip-b.svg (right strip of a two-strip sheet) or preview.png of one frame this photobox may use. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ frameId: string; file: string }> },
): Promise<Response> {
  const auth = await authenticateLicensedDevice(request);
  if ("response" in auth) return auth.response;
  const { frameId, file } = await params;
  if (!UUID.test(frameId) || (file !== "strip.svg" && file !== "strip-b.svg" && file !== "preview.png")) {
    return deviceError(404, "NOT_FOUND", "No such frame file");
  }
  const box = auth.device;
  const frame = await getPrisma().frame.findFirst({
    where: { AND: [{ id: frameId }, framesAvailableTo(box.organizationId)] },
    select: {
      format: true,
      slots: true,
      version: true,
      overlayPng: file !== "preview.png",
      previewPng: file === "preview.png",
    },
  });
  // Same rules as the frame list: on, in schedule, and the event's frames during an event.
  if (!frame || !(await framesForPhotobox(box)).some((f) => f.id === frameId)) return deviceError(404, "NOT_FOUND", "No such frame");
  // Only a two-strip sheet has a right-hand strip.
  if (file === "strip-b.svg" && frame.format !== "STRIP_PAIR") return deviceError(404, "NOT_FOUND", "This frame has no second strip");

  const headers = {
    "Cache-Control": "private, no-cache",
    ETag: `"${frameId}-${frame.version}-${file}"`,
    "X-Frame-Version": String(frame.version),
    "X-Content-Type-Options": "nosniff",
  };
  if (file === "preview.png") {
    return new Response(Buffer.from(frame.previewPng!), { headers: { ...headers, "Content-Type": "image/png" } });
  }
  const svg = frameSvg({ format: frame.format, slots: frame.slots, overlayPng: frame.overlayPng! }, file === "strip-b.svg" ? "right" : "left");
  // A download, not a page: the SVG is only ever rendered by the booth's own template loader.
  return new Response(svg, {
    headers: { ...headers, "Content-Type": "image/svg+xml; charset=utf-8", "Content-Security-Policy": "default-src 'none'; img-src data:; style-src 'unsafe-inline'" },
  });
}
