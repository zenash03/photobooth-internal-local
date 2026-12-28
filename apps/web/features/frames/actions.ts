"use server";

import { FrameAudience, getPrisma, Prisma } from "@memori-abadi/database";
import { revalidatePath } from "next/cache";
import { audit } from "@/lib/server/audit";
import { formatEnum, framesAvailableTo, readFrameForm } from "@/lib/server/frames";
import { canManage, requirePlatformAdmin, requireTenant } from "@/lib/server/tenant";

export type SaveFrameResult = { error: string } | { ok: true; id: string };

function idList(formData: FormData, key: string): string[] {
  try {
    const raw: unknown = JSON.parse(String(formData.get(key) ?? "[]"));
    return Array.isArray(raw) ? raw.filter((v): v is string => typeof v === "string").slice(0, 500) : [];
  } catch {
    return [];
  }
}

/** Keep only photoboxes of this business ([] = all of them). */
async function ownPhotoboxIds(organizationId: string, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await getPrisma().photobox.findMany({ where: { organizationId, id: { in: ids } }, select: { id: true } });
  return rows.map((r) => r.id);
}

const bytes = (b: Uint8Array) => new Uint8Array(b) as Uint8Array<ArrayBuffer>;

// ---------------------------------------------------------------------------
// A business's own frames
// ---------------------------------------------------------------------------

/** Create (frameId null) or change one of the business's own frames. */
export async function saveTenantFrame(slug: string, frameId: string | null, formData: FormData): Promise<SaveFrameResult> {
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return { error: "Only owners and admins can change frames." };
  const input = await readFrameForm(formData, frameId === null);
  if (!input.ok) return { error: input.error };
  const { name, format, slots, categories, availableFrom, availableUntil, overlay, preview } = input.value;
  const photoboxIds = await ownPhotoboxIds(ctx.tenant.id, idList(formData, "photoboxIds"));
  const db = getPrisma();

  let id = frameId;
  if (frameId === null) {
    const frame = await db.frame.create({
      data: {
        organizationId: ctx.tenant.id,
        name,
        format: formatEnum(format),
        slots,
        categories,
        availableFrom,
        availableUntil,
        overlayPng: bytes(overlay!),
        previewPng: bytes(preview!),
        createdById: ctx.viewer.id,
        uses: { create: { organizationId: ctx.tenant.id, enabled: true, photoboxIds } },
      },
      select: { id: true },
    });
    id = frame.id;
  } else {
    const { count } = await db.frame.updateMany({
      where: { id: frameId, organizationId: ctx.tenant.id, archivedAt: null },
      data: {
        name,
        format: formatEnum(format),
        slots,
        categories,
        availableFrom,
        availableUntil,
        ...(overlay ? { overlayPng: bytes(overlay) } : {}),
        ...(preview ? { previewPng: bytes(preview) } : {}),
        version: { increment: 1 },
      },
    });
    if (!count) return { error: "Frame not found." };
    await db.frameUse.upsert({
      where: { frameId_organizationId: { frameId, organizationId: ctx.tenant.id } },
      create: { frameId, organizationId: ctx.tenant.id, enabled: true, photoboxIds },
      update: { photoboxIds },
    });
  }
  await audit(ctx.viewer, {
    action: frameId ? "frame.update" : "frame.create",
    targetType: "frame",
    targetId: id!,
    organizationId: ctx.tenant.id,
    details: { name, format, photos: slots.length, imageReplaced: Boolean(overlay) },
  });
  await linkDesign(formData, ctx.tenant.id, id!);
  revalidatePath(`/t/${slug}/frames`);
  return { ok: true, id: id! };
}

/** Remove one of the business's own frames from every booth (kept for history). */
export async function archiveTenantFrame(slug: string, frameId: string): Promise<void> {
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return;
  const { count } = await getPrisma().frame.updateMany({
    where: { id: frameId, organizationId: ctx.tenant.id, archivedAt: null },
    data: { archivedAt: new Date(), version: { increment: 1 } },
  });
  if (count) await audit(ctx.viewer, { action: "frame.archive", targetType: "frame", targetId: frameId, organizationId: ctx.tenant.id });
  revalidatePath(`/t/${slug}/frames`);
}

export type UseState = { error: string | null; ok: string | null };

/** Turn a frame on or off for this business and choose its photoboxes (works for staff frames too). */
export async function setFrameUse(slug: string, frameId: string, _prev: UseState, formData: FormData): Promise<UseState> {
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return { error: "Only owners and admins can change this.", ok: null };
  const db = getPrisma();
  const frame = await db.frame.findFirst({ where: { AND: [{ id: frameId }, framesAvailableTo(ctx.tenant.id)] }, select: { id: true } });
  if (!frame) return { error: "Frame not found.", ok: null };
  const enabled = formData.get("enabled") === "on";
  const photoboxIds = formData.get("target") === "some" ? await ownPhotoboxIds(ctx.tenant.id, formData.getAll("photoboxId").map(String)) : [];
  if (enabled && formData.get("target") === "some" && photoboxIds.length === 0) {
    return { error: "Pick at least one photobox, or choose “All photoboxes”.", ok: null };
  }
  await db.frameUse.upsert({
    where: { frameId_organizationId: { frameId, organizationId: ctx.tenant.id } },
    create: { frameId, organizationId: ctx.tenant.id, enabled, photoboxIds },
    update: { enabled, photoboxIds },
  });
  await audit(ctx.viewer, {
    action: "frame.use",
    targetType: "frame",
    targetId: frameId,
    organizationId: ctx.tenant.id,
    details: { enabled, photoboxes: photoboxIds.length || "all" },
  });
  revalidatePath(`/t/${slug}/frames`);
  return { error: null, ok: enabled ? "Saved. Photoboxes pick this up within a few minutes." : "Turned off. Photoboxes remove it within a few minutes." };
}

// ---------------------------------------------------------------------------
// Snap2Snap staff frames
// ---------------------------------------------------------------------------

export async function savePlatformFrame(frameId: string | null, formData: FormData): Promise<SaveFrameResult> {
  const viewer = await requirePlatformAdmin();
  const input = await readFrameForm(formData, frameId === null);
  if (!input.ok) return { error: input.error };
  const { name, format, slots, categories, availableFrom, availableUntil, overlay, preview } = input.value;
  const audience = formData.get("audience") === "SELECTED" ? FrameAudience.SELECTED : FrameAudience.ALL;
  const db = getPrisma();
  const orgIds =
    audience === FrameAudience.SELECTED
      ? (await db.organization.findMany({ where: { id: { in: idList(formData, "organizationIds") } }, select: { id: true } })).map((o) => o.id)
      : [];
  if (audience === FrameAudience.SELECTED && orgIds.length === 0) return { error: "Choose at least one business, or publish to all." };

  const id = await db.$transaction(async (tx) => {
    if (frameId === null) {
      const frame = await tx.frame.create({
        data: {
          organizationId: null,
          name,
          format: formatEnum(format),
          slots,
          categories,
          availableFrom,
          availableUntil,
          overlayPng: bytes(overlay!),
          previewPng: bytes(preview!),
          audience,
          createdById: viewer.id,
          audienceOrgs: { create: orgIds.map((organizationId) => ({ organizationId })) },
        },
        select: { id: true },
      });
      return frame.id;
    }
    const { count } = await tx.frame.updateMany({
      where: { id: frameId, organizationId: null, archivedAt: null },
      data: {
        name,
        format: formatEnum(format),
        slots,
        categories,
        availableFrom,
        availableUntil,
        audience,
        ...(overlay ? { overlayPng: bytes(overlay) } : {}),
        ...(preview ? { previewPng: bytes(preview) } : {}),
        version: { increment: 1 },
      },
    });
    if (!count) return null;
    await tx.frameAudienceOrganization.deleteMany({ where: { frameId } });
    if (orgIds.length) await tx.frameAudienceOrganization.createMany({ data: orgIds.map((organizationId) => ({ frameId, organizationId })) });
    return frameId;
  });
  if (!id) return { error: "Frame not found." };
  await audit(viewer, {
    action: frameId ? "frame.update" : "frame.create",
    targetType: "frame",
    targetId: id,
    details: { name, format, photos: slots.length, audience, businesses: orgIds.length, imageReplaced: Boolean(overlay) } satisfies Prisma.InputJsonValue,
  });
  await linkDesign(formData, null, id);
  revalidatePath("/admin/frames");
  return { ok: true, id };
}

export async function archivePlatformFrame(frameId: string): Promise<void> {
  const viewer = await requirePlatformAdmin();
  const { count } = await getPrisma().frame.updateMany({
    where: { id: frameId, organizationId: null, archivedAt: null },
    data: { archivedAt: new Date(), version: { increment: 1 } },
  });
  if (count) await audit(viewer, { action: "frame.archive", targetType: "frame", targetId: frameId });
  revalidatePath("/admin/frames");
}

/** The frame was made in the designer: remember it, so "Update frame" there changes this frame. */
async function linkDesign(formData: FormData, organizationId: string | null, frameId: string): Promise<void> {
  const designId = String(formData.get("designId") ?? "");
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(designId)) return;
  await getPrisma().frameDesign.updateMany({ where: { id: designId, organizationId, archivedAt: null }, data: { frameId } });
}
