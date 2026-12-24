import "server-only";
import { parseBoothTheme, presetTheme, type BoothThemeDoc } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";

/** Looks of a business, newest first, default on top. A broken document falls back to Classic. */
export async function looksOf(organizationId: string) {
  const rows = await getPrisma().boothTheme.findMany({
    where: { organizationId },
    select: { id: true, name: true, document: true, isDefault: true, updatedAt: true, _count: { select: { photoboxes: true } } },
    orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
  });
  return rows.map((r) => ({ ...r, doc: docOrClassic(r.document) }));
}

export function docOrClassic(raw: unknown): BoothThemeDoc {
  const p = parseBoothTheme(raw);
  return p.ok ? p.doc : presetTheme("classic");
}

/** Pictures the business uploaded (shared with the frame designer). */
export async function lookAssets(organizationId: string) {
  return getPrisma().designAsset.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: { createdAt: "desc" }, take: 300 });
}
