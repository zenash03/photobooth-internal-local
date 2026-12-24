import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import { galleryUnavailableMessage, resolveGalleryPhotoDownload } from "@/lib/server/gallery/service";

type RouteContext = { params: Promise<{ token: string; photoId: string }> };

/** Re-validate the grant and redirect to a short-lived signed download URL. */
export async function GET(_request: Request, context: RouteContext): Promise<Response> {
  const { token: rawToken, photoId } = await context.params;
  const token = decodeURIComponent(rawToken);

  try {
    const file = await resolveGalleryPhotoDownload(token, photoId);
    return new Response(null, {
      status: 302,
      headers: {
        Location: file.url,
        "Cache-Control": "private, no-store, max-age=0, must-revalidate",
        Pragma: "no-cache",
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (err) {
    if (!(err instanceof GalleryUnavailableError)) {
      console.error("[gallery] unexpected photo download error");
    }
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
}
