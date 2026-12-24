import { getPrisma } from "@memori-abadi/database";
import { viewerMayOpenShared } from "@/lib/server/designs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An uploaded designer picture, for people who can design for its owner (staff pictures: anyone signed in). Content never changes. */
export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }): Promise<Response> {
  const { assetId } = await params;
  if (!UUID.test(assetId)) return new Response("Not found", { status: 404 });
  const asset = await getPrisma().designAsset.findUnique({ where: { id: assetId }, select: { organizationId: true, mimeType: true, data: true } });
  if (!asset || !(await viewerMayOpenShared(asset.organizationId))) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(asset.data), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
