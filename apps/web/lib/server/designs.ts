import "server-only";
import { getPrisma } from "@memori-abadi/database";
import { canManage, getViewer, requirePlatformAdmin, requireTenant, type Viewer } from "@/lib/server/tenant";

/**
 * Who owns a design or an uploaded picture: one business (organizationId) or the Snap2Snap staff
 * (null). Pages pass a tenant slug, or null for the staff pages under /admin.
 */
export type DesignOwner = {
  viewer: Viewer;
  organizationId: string | null;
  /** Drafts list, e.g. /t/acme/frames/designs or /admin/frames/designs. */
  designsPath: string;
  framesPath: string;
};

export type OwnerResult = { ok: true; owner: DesignOwner } | { ok: false; error: string };

/** For pages and actions. Signed out → /login, wrong tenant → 404 (from requireTenant / requirePlatformAdmin). */
export async function designOwner(slug: string | null): Promise<OwnerResult> {
  if (slug === null) {
    const viewer = await requirePlatformAdmin();
    return { ok: true, owner: { viewer, organizationId: null, designsPath: "/admin/frames/designs", framesPath: "/admin/frames" } };
  }
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return { ok: false, error: "Only owners and admins can design frames." };
  return {
    ok: true,
    owner: { viewer: ctx.viewer, organizationId: ctx.tenant.id, designsPath: `/t/${slug}/frames/designs`, framesPath: `/t/${slug}/frames` },
  };
}

/** For route handlers: may this signed-in person see things owned by `organizationId`? */
export async function viewerMayOpen(organizationId: string | null): Promise<boolean> {
  const viewer = await getViewer();
  if (!viewer) return false;
  if (viewer.isPlatformAdmin) return true;
  if (organizationId === null) return false;
  const t = viewer.tenants.find((x) => x.id === organizationId);
  return Boolean(t && canManage(t.role));
}

export const ownerWhere = (organizationId: string | null) => ({ organizationId });

/**
 * Every picture id belongs to this owner, or to the Snap2Snap staff library (staff templates use
 * those, and a business may keep them when it customises such a template).
 */
export async function assetsBelongTo(organizationId: string | null, ids: string[]): Promise<boolean> {
  if (ids.length === 0) return true;
  const count = await getPrisma().designAsset.count({
    where: { id: { in: ids }, OR: [{ organizationId }, { organizationId: null }] },
  });
  return count === ids.length;
}

/** Staff pictures and template thumbnails are readable by anyone signed in (they're shared templates). */
export async function viewerMayOpenShared(organizationId: string | null): Promise<boolean> {
  if (organizationId !== null) return viewerMayOpen(organizationId);
  return Boolean(await getViewer());
}

export const assetUrl = (id: string) => `/api/designs/assets/${id}`;
export const designFileUrl = (id: string, file: "thumb.jpg" | "export.png", version: Date) =>
  `/api/designs/${id}/${file}?v=${version.getTime()}`;

/** `?design=<id>` on the frame form: the draft's saved print PNG and photo boxes, if it belongs to this owner. */
export async function designHandoff(organizationId: string | null, designId: string | undefined) {
  if (!designId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(designId)) return undefined;
  const { parseDesignDoc } = await import("@memori-abadi/contracts");
  const row = await getPrisma().frameDesign.findFirst({
    where: { id: designId, organizationId, archivedAt: null, isTemplate: false, exportPng: { not: null } },
    select: { id: true, name: true, document: true, updatedAt: true },
  });
  if (!row) return undefined;
  const parsed = parseDesignDoc(row.document);
  if (!parsed.ok) return undefined;
  return { id: row.id, name: row.name, format: parsed.doc.format, slots: parsed.doc.slots, url: designFileUrl(row.id, "export.png", row.updatedAt) };
}
