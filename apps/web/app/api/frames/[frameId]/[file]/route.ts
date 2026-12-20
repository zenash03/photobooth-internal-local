import { getPrisma } from "@memori-abadi/database";
import { getViewer } from "@/lib/server/tenant";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A frame's preview.png or full-size overlay.png for the website (signed-in users only): staff see
 * every frame; members see their business's frames and the staff frames published to it.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ frameId: string; file: string }> }): Promise<Response> {
  const { frameId, file } = await params;
  if (!UUID.test(frameId) || (file !== "preview.png" && file !== "overlay.png")) return new Response("Not found", { status: 404 });
  const viewer = await getViewer();
  if (!viewer) return new Response("Not found", { status: 404 });
  const orgIds = viewer.tenants.map((t) => t.id);
  const frame = await getPrisma().frame.findFirst({
    where: viewer.isPlatformAdmin
      ? { id: frameId }
      : {
          id: frameId,
          OR: [
            { organizationId: { in: orgIds } },
            { organizationId: null, audience: "ALL" },
            { organizationId: null, audienceOrgs: { some: { organizationId: { in: orgIds } } } },
          ],
        },
    select: { previewPng: file === "preview.png", overlayPng: file === "overlay.png" },
  });
  const png = frame?.previewPng ?? frame?.overlayPng;
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
}
