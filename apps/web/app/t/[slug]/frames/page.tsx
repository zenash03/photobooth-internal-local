import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { CategoryFilter, filterByCategory, FrameCard } from "@/components/frames";
import { Badge, ButtonLink, Card, CardTitle, EmptyState, FormSuccess, PageHeader } from "@/components/ui";
import { archiveTenantFrame } from "@/features/frames/actions";
import { ArchiveFrameButton, FrameUseForm } from "@/features/frames/FrameForms";
import { frameMeta, framesAvailableTo, slotsOf } from "@/lib/server/frames";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Frames" };
export const instant = false;

export default async function FramesPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ saved?: string; category?: string }> }) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  const manage = canManage(ctx.role);
  const db = getPrisma();
  const [frames, photoboxes] = await Promise.all([
    db.frame.findMany({
      where: framesAvailableTo(ctx.tenant.id),
      select: {
        ...frameMeta,
        uses: { where: { organizationId: ctx.tenant.id }, select: { enabled: true, photoboxIds: true } },
        events: { where: { event: { organizationId: ctx.tenant.id } }, select: { event: { select: { id: true, name: true } } }, take: 3 },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
    db.photobox.findMany({ where: { organizationId: ctx.tenant.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  const category = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const shown = filterByCategory(frames, category);
  const own = shown.filter((f) => f.organizationId === ctx.tenant.id);
  const staff = shown.filter((f) => f.organizationId === null);
  const filtered = category ? " in this category" : "";
  const boxName = new Map(photoboxes.map((b) => [b.id, b.name]));
  const saved = frames.find((f) => f.id === sp.saved);

  const where = (use: { enabled: boolean; photoboxIds: string[] } | undefined, events: Array<{ event: { id: string; name: string } }>) => {
    if (events.length) return <Badge tone="brand">Event only · {events.map((e) => e.event.name).join(", ")}</Badge>;
    if (use && !use.enabled) return <Badge tone="zinc">Off</Badge>;
    const ids = (use?.photoboxIds ?? []).filter((id) => boxName.has(id));
    return <Badge tone="green">{ids.length ? `On · ${ids.map((id) => boxName.get(id)).join(", ")}` : "On · all photoboxes"}</Badge>;
  };

  const card = (f: (typeof frames)[number], ownFrame: boolean) => (
    <FrameCard key={f.id} frame={f} photos={slotsOf(f.slots).length} badges={where(f.uses[0], f.events)}>
      {manage ? (
        <div className="mt-auto flex flex-wrap items-center gap-3">
          {ownFrame ? (
            <ButtonLink href={`/t/${slug}/frames/${f.id}`} variant="secondary" className="px-3 py-1.5 text-xs">
              Edit
            </ButtonLink>
          ) : null}
          <details className="group">
            <summary className="cursor-pointer text-xs font-semibold text-accent-600 hover:underline">Where it shows</summary>
            <div className="mt-2">
              <FrameUseForm
                slug={slug}
                frameId={f.id}
                enabled={f.uses[0]?.enabled ?? true}
                photoboxIds={f.uses[0]?.photoboxIds ?? []}
                photoboxes={photoboxes}
              />
            </div>
          </details>
          {ownFrame ? <ArchiveFrameButton action={archiveTenantFrame.bind(null, slug, f.id)} name={f.name} /> : null}
        </div>
      ) : null}
    </FrameCard>
  );

  return (
    <>
      <PageHeader
        title="Frames"
        description="Frames your photoboxes offer guests. Upload your own design or use the ones from the Snap2Snap team; booths download changes within about 5 minutes while their license is active."
        actions={
          manage ? (
            <div className="flex gap-2">
              <ButtonLink href={`/t/${slug}/frames/designs`} variant="secondary">
                Design a frame
              </ButtonLink>
              <ButtonLink href={`/t/${slug}/frames/new`}>+ Upload frame</ButtonLink>
            </div>
          ) : null
        }
      />
      {saved ? (
        <div className="mb-6">
          <FormSuccess message={`“${saved.name}” is saved. Photoboxes will download it within about 5 minutes.`} />
        </div>
      ) : null}
      <CategoryFilter
        frames={frames}
        active={category}
        href={(c) => (c ? `/t/${slug}/frames?category=${encodeURIComponent(c)}` : `/t/${slug}/frames`)}
      />
      <Card className="mb-6">
        <CardTitle>Your frames ({own.length})</CardTitle>
        {own.length ? (
          <div className="grid gap-4 xl:grid-cols-2">{own.map((f) => card(f, true))}</div>
        ) : (
          <EmptyState title={`No frames of your own${filtered} yet`}>
            {manage
              ? "Design a PNG with transparent holes where the photos go (strip 600×1800 px or postcard 1200×1800 px), then upload it with “Upload frame”, or make one here with “Design a frame”."
              : "Owners and admins can upload frames."}
          </EmptyState>
        )}
      </Card>
      <Card>
        <CardTitle>From Snap2Snap ({staff.length})</CardTitle>
        {staff.length ? (
          <div className="grid gap-4 xl:grid-cols-2">{staff.map((f) => card(f, false))}</div>
        ) : (
          <EmptyState title={`Nothing published${filtered} yet`}>The Snap2Snap team has not published frames{filtered} for your business yet.</EmptyState>
        )}
      </Card>
    </>
  );
}
