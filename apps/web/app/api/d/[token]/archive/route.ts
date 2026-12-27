import { createHash } from "node:crypto";
import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import { galleryUnavailableMessage, resolveGalleryArchive } from "@/lib/server/gallery/service";
import { clientIp, enforceRateLimit, rateLimitResponse } from "@/lib/server/rate-limit";

type RouteContext = { params: Promise<{ token: string }> };

function tokenKey(token: string): string {
  return createHash("sha256").update(token).digest("hex").slice(0, 24);
}

/** Grant-checked ZIP of all session photos. Never exposes object keys. */
export async function GET(request: Request, context: RouteContext): Promise<Response> {
  let token: string;
  try {
    const { token: raw } = await context.params;
    token = decodeURIComponent(raw).trim();
  } catch {
    return unavailable();
  }

  const limited = await enforceRateLimit({
    bucket: "gallery-archive",
    key: `gallery:${tokenKey(token)}:${clientIp(request)}`,
  });
  if (!limited.ok) return rateLimitResponse(limited.retryAfterSec, "http");

  try {
    const archive = await resolveGalleryArchive(token);
    return new Response(new Uint8Array(archive.zip), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${archive.filename}"`,
        "Content-Length": String(archive.zip.byteLength),
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
        Pragma: "no-cache",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (err) {
    if (!(err instanceof GalleryUnavailableError)) {
      console.error("[gallery] unexpected archive error");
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
