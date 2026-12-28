import { Suspense } from "react";
import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { CategoryFilter, ContactSheet, filterByCategory, FrameCard, frameNumber } from "@/components/frames";
import { Badge, ButtonLink, EmptyState, FormSuccess, PageHeader } from "@/components/ui";
import { archivePlatformFrame } from "@/features/frames/actions";
import { ArchiveFrameButton } from "@/features/frames/FrameForms";
import { frameMeta, slotsOf } from "@/lib/server/frames";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "MemoriAbadi frames" };

/** Auth + uncached Prisma; cannot be an instant segment. */
export const instant = false;

export default function AdminFramesPage({ searchParams }: { searchParams: Promise<{ saved?: string; category?: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Loading frames…</p>}>
      <AdminFramesBody searchParams={searchParams} />
    </Suspense>
  );
}

async function AdminFramesBody({ searchParams }: { searchParams: Promise<{ saved?: string; category?: string }> }) {
  await requirePlatformAdmin();
  const sp = await searchParams;
  const db = getPrisma();
  const [frames, offCounts] = await Promise.all([
    db.frame.findMany({
      where: { organizationId: null, archivedAt: null },
      select: { ...frameMeta, audienceOrgs: { select: { organization: { select: { name: true } } } } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    }),
    db.frameUse.groupBy({ by: ["frameId"], where: { enabled: false, frame: { organizationId: null } }, _count: { _all: true } }),
  ]);
  const off = new Map(offCounts.map((r) => [r.frameId, r._count._all]));
  const saved = frames.find((f) => f.id === sp.saved);
  const category = typeof sp.category === "string" && sp.category ? sp.category : undefined;
  const shown = filterByCategory(frames, category);
  return (
    <>
      <PageHeader
        eyebrow="Platform admin · Frames"
        title="MemoriAbadi frames"
        description="Frames the MemoriAbadi team publishes for businesses. Each business can still turn a frame off or limit it to some photoboxes."
        actions={
          <div className="flex gap-2">
            <ButtonLink href="/admin/frames/designs" variant="secondary">
              Design a frame
            </ButtonLink>
            <ButtonLink href="/admin/frames/new">Upload frame</ButtonLink>
          </div>
        }
      />
      {saved ? (
        <div className="mb-6">
          <FormSuccess message={`“${saved.name}” is published. Photoboxes download it within about 5 minutes.`} />
        </div>
      ) : null}
      <CategoryFilter frames={frames} active={category} href={(c) => (c ? `/admin/frames?category=${encodeURIComponent(c)}` : "/admin/frames")} />
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl text-ink">
          Published <span className="num text-sm font-normal text-muted">({shown.length})</span>
        </h2>
        <span className="label">Numbered S-01 onwards, newest first</span>
      </div>
      {shown.length ? (
        <ContactSheet>
          {shown.map((f, i) => (
            <FrameCard
              key={f.id}
              number={frameNumber("S", i)}
              frame={f}
              photos={slotsOf(f.slots).length}
              badges={
                <>
                  <Badge tone="blue">
                    {f.audience === "ALL" ? "Every business" : `${f.audienceOrgs.length} business${f.audienceOrgs.length === 1 ? "" : "es"}`}
                  </Badge>
                  {off.get(f.id) ? <Badge tone="zinc">Off at {off.get(f.id)}</Badge> : null}
                </>
              }
            >
              {f.audience === "SELECTED" ? (
                <p className="text-xs text-muted">{f.audienceOrgs.map((a) => a.organization.name).join(", ")}</p>
              ) : null}
              <div className="mt-auto flex items-center gap-4 border-t border-dashed border-line pt-3">
                <ButtonLink href={`/admin/frames/${f.id}`} variant="secondary" className="min-h-8 px-3 py-1 text-xs">
                  Edit
                </ButtonLink>
                <ArchiveFrameButton action={archivePlatformFrame.bind(null, f.id)} name={f.name} />
              </div>
            </FrameCard>
          ))}
        </ContactSheet>
      ) : (
        <div className="border border-dashed border-line-strong bg-paper">
          <EmptyState title={category ? "No frames in this category" : "No frames published yet"}>Upload a PNG with transparent holes for the photos to offer it to businesses.</EmptyState>
        </div>
      )}
    </>
  );
}
