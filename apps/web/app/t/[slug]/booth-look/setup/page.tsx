import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { presetTheme } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import { PageHeader } from "@/components/ui";
import { SetupWizard } from "@/features/booth-look/SetupWizard";
import { lookAssets } from "@/lib/server/booth-look-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Set up your booth look" };
export const instant = false;

export default async function SetupPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) redirect(`/t/${slug}/booth-look`);
  // Already set up: go to the looks.
  if (await getPrisma().boothTheme.count({ where: { organizationId: ctx.tenant.id } })) redirect(`/t/${slug}/booth-look`);
  const assets = await lookAssets(ctx.tenant.id);
  return (
    <>
      <PageHeader eyebrow={`Welcome, ${ctx.tenant.name}`} title="Set up your booth look" description="Three short steps. Your photoboxes switch to it when you finish; you can change it any time." />
      <SetupWizard slug={slug} initial={presetTheme("classic", ctx.tenant.name)} assets={assets} />
    </>
  );
}
