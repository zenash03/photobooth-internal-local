"use server";

import {
  designAssetIds,
  DESIGN_ASSET_TYPES,
  MAX_DESIGN_ASSET_BYTES,
  MAX_DESIGN_ASSETS_PER_OWNER,
  MAX_DESIGN_DOC_BYTES,
  MAX_FRAME_PNG_BYTES,
  parseDesignDoc,
  type DesignDoc,
  type FrameFormatName,
} from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { revalidatePath } from "next/cache";
import { imageInfo } from "@/lib/image-info";
import { audit } from "@/lib/server/audit";
import { assetsBelongTo, designFileUrl, designOwner } from "@/lib/server/designs";
import { formatEnum } from "@/lib/server/frames";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_THUMB_BYTES = 600 * 1024;
const MAX_TEMPLATES_PER_OWNER = 100;

export type SaveDesignResult = { ok: true; id: string; savedAt: string; warnings: string[] } | { ok: false; error: string };
export type UploadAssetResult =
  | { ok: true; asset: { id: string; name: string; width: number; height: number; mimeType: string } }
  | { ok: false; error: string };

const bytes = (b: Uint8Array) => new Uint8Array(b) as Uint8Array<ArrayBuffer>;

async function fileBytes(v: FormDataEntryValue | null, max: number): Promise<Uint8Array | null | "too-big"> {
  if (!(v instanceof File) || v.size === 0) return null;
  if (v.size > max) return "too-big";
  return new Uint8Array(await v.arrayBuffer());
}

/**
 * Save a draft (designId null = new). The browser sends the document, a small thumbnail and the
 * rendered print PNG (photo holes transparent) so "Use as frame" can hand it straight to the frame form.
 */
export async function saveDesign(slug: string | null, designId: string | null, formData: FormData): Promise<SaveDesignResult> {
  const r = await designOwner(slug);
  if (!r.ok) return r;
  const { owner } = r;
  if (designId !== null && !UUID.test(designId)) return { ok: false, error: "Design not found." };

  const name = String(formData.get("name") ?? "").trim().slice(0, 80) || "Untitled design";
  const json = String(formData.get("document") ?? "");
  if (json.length > MAX_DESIGN_DOC_BYTES) return { ok: false, error: "This design is too large to save. Remove some elements." };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "The design could not be read." };
  }
  const parsed = parseDesignDoc(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const doc = parsed.doc;
  if (!(await assetsBelongTo(owner.organizationId, designAssetIds(doc)))) {
    return { ok: false, error: "A picture in this design is missing or was deleted. Remove it and save again." };
  }

  const thumb = await fileBytes(formData.get("thumbnail"), MAX_THUMB_BYTES);
  const png = await fileBytes(formData.get("exportPng"), MAX_FRAME_PNG_BYTES);
  if (thumb === "too-big") return { ok: false, error: "The preview picture is too large." };
  if (png === "too-big") return { ok: false, error: "At print size this design is larger than 8 MB. Use fewer or smaller pictures." };
  if (thumb && imageInfo(thumb)?.type !== "image/jpeg") return { ok: false, error: "The preview must be a JPEG." };
  if (png) {
    const info = imageInfo(png);
    const want = { strip: [600, 1800], "strip-pair": [1200, 1800], postcard: [1200, 1800] }[doc.format];
    if (info?.type !== "image/png" || info.width !== want[0] || info.height !== want[1]) {
      return { ok: false, error: "The rendered print has the wrong size. Reload the editor and try again." };
    }
  }

  const db = getPrisma();
  const data = {
    name,
    format: formatEnum(doc.format),
    document: doc,
    updatedById: owner.viewer.id,
    ...(thumb ? { thumbnail: bytes(thumb) } : {}),
    ...(png ? { exportPng: bytes(png) } : {}),
  };
  let id: string;
  let savedAt: Date;
  if (designId === null) {
    const row = await db.frameDesign.create({
      data: { ...data, organizationId: owner.organizationId, createdById: owner.viewer.id },
      select: { id: true, updatedAt: true },
    });
    id = row.id;
    savedAt = row.updatedAt;
    await audit(owner.viewer, { action: "design.create", targetType: "frameDesign", targetId: id, organizationId: owner.organizationId, details: { name } });
  } else {
    const { count } = await db.frameDesign.updateMany({ where: { id: designId, organizationId: owner.organizationId, archivedAt: null, isTemplate: false }, data });
    if (!count) return { ok: false, error: "Design not found." };
    id = designId;
    savedAt = (await db.frameDesign.findUniqueOrThrow({ where: { id }, select: { updatedAt: true } })).updatedAt;
  }
  // No revalidatePath here: it would re-render the open editor's route under it (the list page reads fresh data anyway).
  return { ok: true, id, savedAt: savedAt.toISOString(), warnings: parsed.warnings };
}

export async function archiveDesign(slug: string | null, designId: string): Promise<void> {
  const r = await designOwner(slug);
  if (!r.ok || !UUID.test(designId)) return;
  const { count } = await getPrisma().frameDesign.updateMany({
    where: { id: designId, organizationId: r.owner.organizationId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  if (count) {
    await audit(r.owner.viewer, { action: "design.archive", targetType: "frameDesign", targetId: designId, organizationId: r.owner.organizationId });
  }
  revalidatePath(r.owner.designsPath);
}

/** Copy a draft (e.g. to make a Christmas version of a frame). */
export async function duplicateDesign(slug: string | null, designId: string): Promise<SaveDesignResult> {
  const r = await designOwner(slug);
  if (!r.ok) return r;
  if (!UUID.test(designId)) return { ok: false, error: "Design not found." };
  const db = getPrisma();
  const src = await db.frameDesign.findFirst({
    where: { id: designId, organizationId: r.owner.organizationId, archivedAt: null, isTemplate: false },
    select: { name: true, format: true, document: true, thumbnail: true, exportPng: true },
  });
  if (!src) return { ok: false, error: "Design not found." };
  const row = await db.frameDesign.create({
    data: {
      ...src,
      document: src.document ?? {},
      name: `${src.name} (copy)`.slice(0, 80),
      organizationId: r.owner.organizationId,
      createdById: r.owner.viewer.id,
      updatedById: r.owner.viewer.id,
    },
    select: { id: true, updatedAt: true },
  });
  revalidatePath(r.owner.designsPath);
  return { ok: true, id: row.id, savedAt: row.updatedAt.toISOString(), warnings: [] };
}

/** A picture for the designer's Uploads (PNG with transparency, JPEG or WebP). */
export async function uploadDesignAsset(slug: string | null, formData: FormData): Promise<UploadAssetResult> {
  const r = await designOwner(slug);
  if (!r.ok) return r;
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "Choose a picture." };
  if (file.size > MAX_DESIGN_ASSET_BYTES) return { ok: false, error: "Pictures can be at most 10 MB." };
  const data = new Uint8Array(await file.arrayBuffer());
  const info = imageInfo(data);
  if (!info || !(DESIGN_ASSET_TYPES as readonly string[]).includes(info.type)) {
    return { ok: false, error: "Only PNG, JPG or WebP pictures can be used." };
  }
  const db = getPrisma();
  const count = await db.designAsset.count({ where: { organizationId: r.owner.organizationId } });
  if (count >= MAX_DESIGN_ASSETS_PER_OWNER) return { ok: false, error: `You can keep at most ${MAX_DESIGN_ASSETS_PER_OWNER} pictures. Delete some first.` };
  const name = (file.name || "picture").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 80) || "picture";
  const asset = await db.designAsset.create({
    data: {
      organizationId: r.owner.organizationId,
      name,
      mimeType: info.type,
      width: info.width,
      height: info.height,
      sizeBytes: data.length,
      data: bytes(data),
      createdById: r.owner.viewer.id,
    },
    select: { id: true, name: true, width: true, height: true, mimeType: true },
  });
  return { ok: true, asset };
}

/** Removes the picture from Uploads. Designs that used it show an empty box until it is replaced. */
export async function deleteDesignAsset(slug: string | null, assetId: string): Promise<{ ok: boolean }> {
  const r = await designOwner(slug);
  if (!r.ok || !UUID.test(assetId)) return { ok: false };
  const { count } = await getPrisma().designAsset.deleteMany({ where: { id: assetId, organizationId: r.owner.organizationId } });
  return { ok: count > 0 };
}

export type SavedTemplate = {
  id: string;
  name: string;
  format: FrameFormatName;
  doc: DesignDoc;
  /** Made by this business (can delete) or by Snap2Snap staff (shared). */
  mine: boolean;
  thumbUrl: string;
};

/**
 * Save the current design as a template (a copy; the draft stays a draft). A business's templates
 * are for that business; staff templates are offered to every business.
 */
export async function saveAsTemplate(slug: string | null, formData: FormData): Promise<{ ok: true; template: SavedTemplate } | { ok: false; error: string }> {
  const r = await designOwner(slug);
  if (!r.ok) return r;
  const { owner } = r;
  const name = String(formData.get("name") ?? "").trim().slice(0, 60);
  if (!name) return { ok: false, error: "Give the template a name." };
  const json = String(formData.get("document") ?? "");
  if (json.length > MAX_DESIGN_DOC_BYTES) return { ok: false, error: "This design is too large to save." };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "The design could not be read." };
  }
  const parsed = parseDesignDoc(raw);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  if (!(await assetsBelongTo(owner.organizationId, designAssetIds(parsed.doc)))) {
    return { ok: false, error: "A picture in this design is missing or was deleted. Remove it and try again." };
  }
  const thumb = await fileBytes(formData.get("thumbnail"), MAX_THUMB_BYTES);
  if (thumb === "too-big" || (thumb && imageInfo(thumb)?.type !== "image/jpeg")) return { ok: false, error: "The preview picture could not be saved." };
  const db = getPrisma();
  const count = await db.frameDesign.count({ where: { organizationId: owner.organizationId, isTemplate: true, archivedAt: null } });
  if (count >= MAX_TEMPLATES_PER_OWNER) return { ok: false, error: `You can keep at most ${MAX_TEMPLATES_PER_OWNER} templates. Delete one first.` };
  const row = await db.frameDesign.create({
    data: {
      organizationId: owner.organizationId,
      name,
      format: formatEnum(parsed.doc.format),
      document: parsed.doc,
      isTemplate: true,
      ...(thumb ? { thumbnail: bytes(thumb) } : {}),
      createdById: owner.viewer.id,
      updatedById: owner.viewer.id,
    },
    select: { id: true, updatedAt: true },
  });
  await audit(owner.viewer, { action: "design.template", targetType: "frameDesign", targetId: row.id, organizationId: owner.organizationId, details: { name } });
  return {
    ok: true,
    template: { id: row.id, name, format: parsed.doc.format, doc: parsed.doc, mine: true, thumbUrl: designFileUrl(row.id, "thumb.jpg", row.updatedAt) },
  };
}

export async function deleteTemplate(slug: string | null, templateId: string): Promise<{ ok: boolean }> {
  const r = await designOwner(slug);
  if (!r.ok || !UUID.test(templateId)) return { ok: false };
  const { count } = await getPrisma().frameDesign.updateMany({
    where: { id: templateId, organizationId: r.owner.organizationId, isTemplate: true, archivedAt: null },
    data: { archivedAt: new Date() },
  });
  return { ok: count > 0 };
}
