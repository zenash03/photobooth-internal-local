import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { BoothFontFaces, BoothPreview } from "@/features/booth-look/BoothPreview";
import { LookListActions } from "@/features/booth-look/LookListActions";
import { lookAssetMap } from "@/features/booth-look/urls";
import { looksOf } from "@/lib/server/booth-look-pages";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Booth look" };
export const instant = false;

export default async function BoothLookPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ created?: string }> }) {
  const { slug } = await params;
  const { created } = await searchParams;
  const ctx = await requireTenant(slug);
  const base = `/t/${slug}/booth-look`;
  if (!canManage(ctx.role)) {
    return (
      <>
        <PageHeader title="Booth look" />
        <Card>
          <EmptyState title="Owners and admins only">Ask an owner of {ctx.tenant.name} to change how the booths look.</EmptyState>
        </Card>
      </>
    );
  }
  const [looks, boxes] = await Promise.all([
    looksOf(ctx.tenant.id),
    getPrisma().photobox.count({ where: { organizationId: ctx.tenant.id } }),
  ]);
  const defaultLook = looks.find((l) => l.isDefault);
  return (
    <>
      <BoothFontFaces />
      <PageHeader
        title="Booth look"
        description="Colours, fonts, logo and words on your photobox screens. The default look is used on every photobox, unless a photobox has its own."
        actions={looks.length ? <ButtonLink href={`${base}/new`}>+ New look</ButtonLink> : undefined}
      />
      {created ? (
        <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-sm text-ok ring-1 ring-ok/30" data-testid="look-created">
          Your booth look is saved. Booths linked to the website switch to it within about 5 minutes.
        </p>
      ) : null}
      {looks.length === 0 ? (
        <Card>
          <EmptyState title="Your booths use the standard look">
            Give them your colours, fonts, logo and words in three short steps.
            <div className="mt-4 flex justify-center gap-2">
              <ButtonLink href={`${base}/setup`} data-testid="start-setup">
                Set up my booth look
              </ButtonLink>
            </div>
          </EmptyState>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {looks.map((l) => (
            <Card key={l.id} className="overflow-hidden p-0" data-testid="look-card">
              <Link href={`${base}/${l.id}`} className="block">
                <BoothPreview doc={l.doc} screen="start" assetUrls={lookAssetMap(l.doc)} className="pointer-events-none w-full" />
              </Link>
              <div className="space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <Link href={`${base}/${l.id}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">
                    {l.name}
                  </Link>
                  {l.isDefault ? <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-600">Default</span> : null}
                </div>
                <p className="text-xs text-muted">
                  {l.isDefault
                    ? `${boxes - looks.filter((x) => !x.isDefault).reduce((n, x) => n + x._count.photoboxes, 0)} of ${boxes} photobox${boxes === 1 ? "" : "es"}`
                    : `${l._count.photoboxes} photobox${l._count.photoboxes === 1 ? "" : "es"}`}
                </p>
                <LookListActions slug={slug} id={l.id} isDefault={l.isDefault} canDelete={!l.isDefault || looks.length === 1} />
              </div>
            </Card>
          ))}
        </div>
      )}
      {defaultLook ? null : looks.length ? <p className="mt-4 text-sm text-bad">No default look: make one the default.</p> : null}
    </>
  );
}
