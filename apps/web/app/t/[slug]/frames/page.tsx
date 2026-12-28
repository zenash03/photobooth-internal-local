import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { CategoryFilter, ContactSheet, filterByCategory, FrameCard, frameNumber } from "@/components/frames";
import { Badge, ButtonLink, EmptyState, FormSuccess, PageHeader } from "@/components/ui";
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
    if (events.length) return <Badge tone="blue">Event only · {events.map((e) => e.event.name).join(", ")}</Badge>;
    if (use && !use.enabled) return <Badge tone="zinc">Off</Badge>;
    const ids = (use?.photoboxIds ?? []).filter((id) => boxName.has(id));
    return <Badge tone="green">{ids.length ? `On · ${ids.map((id) => boxName.get(id)).join(", ")}` : "On · all photoboxes"}</Badge>;
  };

  const card = (f: (typeof frames)[number], ownFrame: boolean, index: number) => (
    <FrameCard key={f.id} frame={f} number={frameNumber(ownFrame ? "F" : "S", index)} photos={slotsOf(f.slots).length} badges={where(f.uses[0], f.events)}>
      {manage ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dashed border-line pt-3">
          {ownFrame ? (
            <ButtonLink href={`/t/${slug}/frames/${f.id}`} variant="secondary" className="min-h-8 px-3 py-1 text-xs">
              Edit
            </ButtonLink>
          ) : null}
          <details className="group">
            <summary className="cursor-pointer text-xs font-medium text-accent-600 hover:underline">Where it shows</summary>
            <div className="mt-2 border border-line bg-cream p-3">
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
        eyebrow="Content · Frames"
        description="Frames your photoboxes offer guests: your own uploads and designs, and the ones the MemoriAbadi team publishes. Booths with an active license download changes within about 5 minutes."
        actions={
          manage ? (
            <div className="flex gap-2">
              <ButtonLink href={`/t/${slug}/frames/designs`} variant="secondary">
                Design a frame
              </ButtonLink>
              <ButtonLink href={`/t/${slug}/frames/new`}>Upload frame</ButtonLink>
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
      <SheetHeading title="Your frames" count={own.length} note="Numbered F-01 onwards, newest first" />
      {own.length ? (
        <ContactSheet>{own.map((f, i) => card(f, true, i))}</ContactSheet>
      ) : (
        <div className="border border-dashed border-line-strong bg-paper">
          <EmptyState title={`No frames of your own${filtered} yet`}>
            {manage
              ? "Design a PNG with transparent holes where the photos go (strip 600×1800 px or postcard 1200×1800 px), then upload it with “Upload frame”, or make one here with “Design a frame”."
              : "Owners and admins can upload frames."}
          </EmptyState>
        </div>
      )}
      <div className="mt-10">
        <SheetHeading title="From MemoriAbadi" count={staff.length} note="Published by the MemoriAbadi team, numbered S-01 onwards" />
      </div>
      {staff.length ? (
        <ContactSheet>{staff.map((f, i) => card(f, false, i))}</ContactSheet>
      ) : (
        <div className="border border-dashed border-line-strong bg-paper">
          <EmptyState title={`Nothing published${filtered} yet`}>The MemoriAbadi team has not published frames{filtered} for your business yet.</EmptyState>
        </div>
      )}
    </>
  );
}

function SheetHeading({ title, count, note }: { title: string; count: number; note: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 className="text-xl text-ink">
        {title} <span className="num text-sm font-normal text-muted">({count})</span>
      </h2>
      <span className="label">{note}</span>
    </div>
  );
}
