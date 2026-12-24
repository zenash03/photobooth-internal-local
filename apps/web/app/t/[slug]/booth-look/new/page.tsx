import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { presetTheme } from "@memori-abadi/contracts";
import { LookEditor } from "@/features/booth-look/LookEditor";
import { lookAssets } from "@/lib/server/booth-look-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "New booth look" };
export const instant = false;

export default async function NewLookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) redirect(`/t/${slug}/booth-look`);
  const assets = await lookAssets(ctx.tenant.id);
  return <LookEditor slug={slug} look={{ id: null, name: "New look", doc: presetTheme("classic", ctx.tenant.name), isDefault: false }} photoboxes={[]} assets={assets} />;
}
