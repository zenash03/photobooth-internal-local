import type { Metadata } from "next";
import Link from "next/link";
import { getPrisma } from "@memori-abadi/database";
import { Badge, ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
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
        eyebrow="Content · Booth look"
        title="Booth look"
        description="Colours, fonts, logo and words on your photobox screens. The default look is used on every photobox, unless a photobox has its own."
        actions={looks.length ? <ButtonLink href={`${base}/new`}>New look</ButtonLink> : undefined}
      />
      {created ? (
        <p className="mb-6 border-l-2 border-ok bg-ok-50 px-3 py-2 text-sm text-ok" data-testid="look-created">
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
        <div className="grid border-t border-l border-line sm:grid-cols-2 xl:grid-cols-3">
          {looks.map((l, i) => (
            <section key={l.id} className="flex flex-col border-r border-b border-line bg-paper p-4" data-testid="look-card">
              <Link href={`${base}/${l.id}`} className="block border border-line bg-cream-200 p-3 hover:border-ink">
                <BoothPreview doc={l.doc} screen="start" assetUrls={lookAssetMap(l.doc)} className="pointer-events-none w-full" />
              </Link>
              <div className="mt-3 flex items-baseline justify-between gap-2 border-b border-line pb-1.5">
                <span className="num text-xs font-semibold text-ink">L-{String(i + 1).padStart(2, "0")}</span>
                <span className="label">Start screen</span>
              </div>
              <div className="mt-2 flex flex-1 flex-col gap-2">
                <div className="flex items-center gap-2">
                  <Link href={`${base}/${l.id}`} className="min-w-0 flex-1 truncate font-display text-base hover:underline hover:underline-offset-4">
                    {l.name}
                  </Link>
                  {l.isDefault ? <Badge tone="brand">Default</Badge> : null}
                </div>
                <p className="num text-xs text-muted">
                  {l.isDefault
                    ? `${boxes - looks.filter((x) => !x.isDefault).reduce((n, x) => n + x._count.photoboxes, 0)} of ${boxes} photobox${boxes === 1 ? "" : "es"}`
                    : `${l._count.photoboxes} photobox${l._count.photoboxes === 1 ? "" : "es"}`}
                </p>
                <LookListActions slug={slug} id={l.id} isDefault={l.isDefault} canDelete={!l.isDefault || looks.length === 1} />
              </div>
            </section>
          ))}
        </div>
      )}
      {defaultLook ? null : looks.length ? <p className="mt-4 border-l-2 border-bad bg-bad-50 px-3 py-2 text-sm text-bad">No default look: make one the default.</p> : null}
    </>
  );
}
