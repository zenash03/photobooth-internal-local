import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import { galleryUnavailableMessage, resolveGalleryPhotoStream } from "@/lib/server/gallery/service";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

type RouteContext = { params: Promise<{ token: string; photoId: string }> };

function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex").slice(0, 24);
}

/**
 * Same-origin image stream for gallery UI (canvas / video). Grant-checked.
 * Does not redirect to R2 — keeps the browser origin clean for canvas use.
 */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  let token: string;
  let photoId: string;
  try {
    const params = await context.params;
    token = decodeURIComponent(params.token).trim();
    photoId = params.photoId.trim();
  } catch {
    return unavailable();
  }

  const limited = await enforceRateLimit({
    bucket: "gallery-media",
    key: `gallery-media:${tokenKey(token)}:${clientIp(request)}`,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "http");

  try {
    const file = await resolveGalleryPhotoStream(token, photoId, "inline");
    const webStream = Readable.toWeb(file.body) as ReadableStream;
    const headers = new Headers({
      "Content-Type": file.contentType,
      "Cache-Control": "private, no-store, max-age=0, must-revalidate",
      Pragma: "no-cache",
      "Referrer-Policy": "no-referrer",
      "Content-Disposition": `inline; filename="${file.filename.replace(/[^\w.\-]+/g, "_")}"`,
    });
    if (file.contentLength != null) headers.set("Content-Length", String(file.contentLength));
    return new Response(webStream, { status: 200, headers });
  } catch (err) {
    if (!(err instanceof GalleryUnavailableError)) {
      console.error("[gallery] unexpected media stream error");
    }
    return unavailable();
  }
}

function unavailable(): Response {
  return Response.json(
    { error: galleryUnavailableMessage() },
    {
      status: 404,
      headers: {
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
        Pragma: "no-cache",
      },
    },
  );
}
