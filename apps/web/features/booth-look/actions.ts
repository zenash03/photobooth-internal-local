"use server";

import { revalidatePath } from "next/cache";
import { boothThemeAssetIds, parseBoothTheme, presetTheme, type BoothThemeDoc } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { audit } from "@/lib/server/audit";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_LOOKS = 30;

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function manager(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return canManage(ctx.role) ? ctx : null;
}

/** Check the document and that its pictures belong to this business. */
async function checkDoc(ctx: TenantContext, raw: unknown): Promise<Result<{ doc: BoothThemeDoc }>> {
  const parsed = parseBoothTheme(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const ids = boothThemeAssetIds(parsed.doc);
  if (ids.length) {
    const n = await getPrisma().designAsset.count({ where: { id: { in: ids }, organizationId: ctx.tenant.id } });
    if (n !== ids.length) return { ok: false, error: "The logo or picture was deleted. Choose it again." };
  }
  return { ok: true, doc: parsed.doc };
}

const cleanName = (s: unknown) => String(s ?? "").trim().slice(0, 60);

/** A new look; the first one of a business becomes its default. */
export async function createLook(slug: string, input: { name: string; document: unknown; makeDefault?: boolean }): Promise<Result<{ id: string }>> {
  const ctx = await manager(slug);
  if (!ctx) return { ok: false, error: "Only owners and admins can change the booth look." };
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "Give the look a name." };
  const checked = await checkDoc(ctx, input.document);
  if (!checked.ok) return checked;
  const db = getPrisma();
  const count = await db.boothTheme.count({ where: { organizationId: ctx.tenant.id } });
  if (count >= MAX_LOOKS) return { ok: false, error: `A business can keep at most ${MAX_LOOKS} looks.` };
  const makeDefault = input.makeDefault || count === 0;
  const row = await db.$transaction(async (tx) => {
    if (makeDefault) await tx.boothTheme.updateMany({ where: { organizationId: ctx.tenant.id, isDefault: true }, data: { isDefault: false } });
    return tx.boothTheme.create({
      data: { organizationId: ctx.tenant.id, name, document: checked.doc, isDefault: makeDefault, createdById: ctx.viewer.id, updatedById: ctx.viewer.id },
      select: { id: true },
    });
  });
  await audit(ctx.viewer, { action: "boothTheme.create", targetType: "BoothTheme", targetId: row.id, organizationId: ctx.tenant.id, details: { name, isDefault: makeDefault } });
  revalidatePath(`/t/${slug}`, "layout");
  return { ok: true, id: row.id };
}

/** Save a look and which photoboxes use it (on top of the default). */
export async function saveLook(slug: string, id: string, input: { name: string; document: unknown; photoboxIds: string[] }): Promise<Result> {
  const ctx = await manager(slug);
  if (!ctx) return { ok: false, error: "Only owners and admins can change the booth look." };
  if (!UUID.test(id)) return { ok: false, error: "Look not found." };
  const name = cleanName(input.name);
  if (!name) return { ok: false, error: "Give the look a name." };
  const checked = await checkDoc(ctx, input.document);
  if (!checked.ok) return checked;
  const ids = [...new Set(input.photoboxIds.filter((x) => UUID.test(x)))];
  const db = getPrisma();
  const done = await db.$transaction(async (tx) => {
    const { count } = await tx.boothTheme.updateMany({ where: { id, organizationId: ctx.tenant.id }, data: { name, document: checked.doc, updatedById: ctx.viewer.id } });
    if (!count) return false;
    // Only this business's photoboxes.
    await tx.photobox.updateMany({ where: { organizationId: ctx.tenant.id, boothThemeId: id, id: { notIn: ids } }, data: { boothThemeId: null } });
    if (ids.length) await tx.photobox.updateMany({ where: { organizationId: ctx.tenant.id, id: { in: ids } }, data: { boothThemeId: id } });
    return true;
  });
  if (!done) return { ok: false, error: "Look not found." };
  await audit(ctx.viewer, { action: "boothTheme.update", targetType: "BoothTheme", targetId: id, organizationId: ctx.tenant.id, details: { name, photoboxes: ids.length } });
  revalidatePath(`/t/${slug}/booth-look`, "layout");
  return { ok: true };
}

export async function setDefaultLook(slug: string, id: string): Promise<Result> {
  const ctx = await manager(slug);
  if (!ctx || !UUID.test(id)) return { ok: false, error: "Look not found." };
  const db = getPrisma();
  const exists = await db.boothTheme.count({ where: { id, organizationId: ctx.tenant.id } });
  if (!exists) return { ok: false, error: "Look not found." };
  await db.$transaction([
    db.boothTheme.updateMany({ where: { organizationId: ctx.tenant.id, isDefault: true }, data: { isDefault: false } }),
    db.boothTheme.update({ where: { id }, data: { isDefault: true } }),
  ]);
  await audit(ctx.viewer, { action: "boothTheme.default", targetType: "BoothTheme", targetId: id, organizationId: ctx.tenant.id, details: {} });
  revalidatePath(`/t/${slug}/booth-look`, "layout");
  return { ok: true };
}

export async function duplicateLook(slug: string, id: string): Promise<Result<{ id: string }>> {
  const ctx = await manager(slug);
  if (!ctx || !UUID.test(id)) return { ok: false, error: "Look not found." };
  const src = await getPrisma().boothTheme.findFirst({ where: { id, organizationId: ctx.tenant.id }, select: { name: true, document: true } });
  if (!src) return { ok: false, error: "Look not found." };
  return createLook(slug, { name: `${src.name} (copy)`.slice(0, 60), document: src.document, makeDefault: false });
}

/** Photoboxes that used it go back to the default look. The default itself can't be deleted while others exist. */
export async function deleteLook(slug: string, id: string): Promise<Result> {
  const ctx = await manager(slug);
  if (!ctx || !UUID.test(id)) return { ok: false, error: "Look not found." };
  const db = getPrisma();
  const row = await db.boothTheme.findFirst({ where: { id, organizationId: ctx.tenant.id }, select: { isDefault: true, name: true } });
  if (!row) return { ok: false, error: "Look not found." };
  const others = await db.boothTheme.count({ where: { organizationId: ctx.tenant.id, id: { not: id } } });
  if (row.isDefault && others > 0) return { ok: false, error: "Make another look the default first." };
  await db.boothTheme.delete({ where: { id } });
  await audit(ctx.viewer, { action: "boothTheme.delete", targetType: "BoothTheme", targetId: id, organizationId: ctx.tenant.id, details: { name: row.name } });
  revalidatePath(`/t/${slug}/booth-look`, "layout");
  return { ok: true };
}

/** Starting point for a new look: a ready-made one with the business's name on it. */
export async function starterLook(slug: string, presetId: string): Promise<BoothThemeDoc> {
  const ctx = await requireTenant(slug);
  return presetTheme(presetId, ctx.tenant.name);
}
