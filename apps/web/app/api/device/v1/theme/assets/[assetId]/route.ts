import { getPrisma } from "@memori-abadi/database";
import { boothThemeAssetIds, parseBoothTheme } from "@memori-abadi/contracts";
import { deviceError } from "@/lib/server/device-api";
import { themeRowForPhotobox } from "@/lib/server/booth-themes";
import { authenticateLicensedDevice } from "@/lib/server/device-frames";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The logo or start-screen picture of the look this photobox shows (nothing else). */
export async function GET(request: Request, { params }: { params: Promise<{ assetId: string }> }): Promise<Response> {
  const auth = await authenticateLicensedDevice(request);
  if ("response" in auth) return auth.response;
  const { assetId } = await params;
  if (!UUID.test(assetId)) return deviceError(404, "NOT_FOUND", "No such picture");
  const row = await themeRowForPhotobox(auth.device);
  const parsed = row ? parseBoothTheme(row.document) : null;
  if (!parsed?.ok || !boothThemeAssetIds(parsed.doc).includes(assetId)) return deviceError(404, "NOT_FOUND", "No such picture");
  const asset = await getPrisma().designAsset.findFirst({
    where: { id: assetId, organizationId: auth.device.organizationId },
    select: { data: true, mimeType: true },
  });
  if (!asset) return deviceError(404, "NOT_FOUND", "No such picture");
  return new Response(Buffer.from(asset.data), {
    headers: { "Content-Type": asset.mimeType, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
