import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getPrisma } from "@memori-abadi/database";
import { LookEditor } from "@/features/booth-look/LookEditor";
import { docOrClassic, lookAssets } from "@/lib/server/booth-look-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Booth look" };
export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditLookPage({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) redirect(`/t/${slug}/booth-look`);
  if (!UUID.test(id)) notFound();
  const db = getPrisma();
  const look = await db.boothTheme.findFirst({ where: { id, organizationId: ctx.tenant.id }, select: { id: true, name: true, document: true, isDefault: true } });
  if (!look) notFound();
  const [photoboxes, assets] = await Promise.all([
    db.photobox.findMany({ where: { organizationId: ctx.tenant.id }, select: { id: true, name: true, location: true, boothThemeId: true }, orderBy: { name: "asc" } }),
    lookAssets(ctx.tenant.id),
  ]);
  return (
    <LookEditor
      key={look.id}
      slug={slug}
      look={{ id: look.id, name: look.name, doc: docOrClassic(look.document), isDefault: look.isDefault }}
      photoboxes={photoboxes}
      assets={assets}
    />
  );
}
