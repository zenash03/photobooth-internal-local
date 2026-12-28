import "server-only";
import { createHash } from "node:crypto";
import {
  boothThemeAssetIds,
  parseBoothTheme,
  toBoothOverride,
  type BoothThemeDoc,
  type BoothThemeResponse,
} from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { liveEventForPhotobox } from "./frames";

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

const THEME_ROW = { id: true, name: true, document: true, organizationId: true } as const;

/**
 * The look a photobox shows: its live event's look, else its own, else the business's default,
 * else none (the booth keeps its built-in look).
 */
export async function themeRowForPhotobox(box: { id: string; organizationId: string }) {
  const db = getPrisma();
  const event = await liveEventForPhotobox(box);
  if (event?.boothThemeId) {
    const look = await db.boothTheme.findFirst({ where: { id: event.boothThemeId, organizationId: box.organizationId }, select: THEME_ROW });
    if (look) return look;
  }
  const own = await db.photobox.findUnique({
    where: { id: box.id },
    select: { boothTheme: { select: { id: true, name: true, document: true, organizationId: true } } },
  });
  // A look from another business is never used (assignment is checked on save; this is belt and braces).
  if (own?.boothTheme && own.boothTheme.organizationId === box.organizationId) return own.boothTheme;
  return db.boothTheme.findFirst({
    where: { organizationId: box.organizationId, isDefault: true },
    select: { id: true, name: true, document: true, organizationId: true },
  });
}

/** GET /api/device/v1/theme body for this photobox. */
export async function boothThemeResponse(box: { id: string; organizationId: string }): Promise<BoothThemeResponse> {
  const row = await themeRowForPhotobox(box);
  if (!row) return { theme: null };
  const parsed = parseBoothTheme(row.document);
  if (!parsed.ok) return { theme: null };
  const doc: BoothThemeDoc = parsed.doc;
  const ids = boothThemeAssetIds(doc);
  const assets = ids.length
    ? await getPrisma().designAsset.findMany({
        where: { id: { in: ids }, organizationId: box.organizationId },
        select: { id: true, mimeType: true, sizeBytes: true },
      })
    : [];
  const byId = new Map(assets.map((a) => [a.id, a]));
  // A deleted picture is simply left out (no logo / plain background), never fatal.
  const usable: BoothThemeDoc = {
    ...doc,
    logo: doc.logo && byId.has(doc.logo.assetId) ? doc.logo : null,
    background: doc.background && byId.has(doc.background.assetId) ? doc.background : null,
  };
  const nameOf = (kind: "logo" | "background", assetId: string) => `${kind}-${assetId}.${EXT[byId.get(assetId)!.mimeType] ?? "png"}`;
  const { override, fonts } = toBoothOverride(usable, row.name, nameOf);
  const files = [
    ...fonts.map((f) => ({ name: f, url: `/booth-fonts/${f}` })),
    ...(["logo", "background"] as const).flatMap((kind) => {
      const ref = usable[kind];
      if (!ref) return [];
      const a = byId.get(ref.assetId)!;
      return [{ name: nameOf(kind, a.id), url: `/api/device/v1/theme/assets/${a.id}`, bytes: a.sizeBytes }];
    }),
  ];
  const version = createHash("sha256").update(JSON.stringify({ id: row.id, override, files })).digest("hex").slice(0, 16);
  return { theme: { id: row.id, name: row.name, version, override, files } };
}
