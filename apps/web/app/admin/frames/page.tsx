import type { Metadata } from "next";
import { getPrisma } from "@snap2snap/database";
import { FrameCard } from "@/components/frames";
import { Badge, ButtonLink, Card, CardTitle, EmptyState, FormSuccess, PageHeader } from "@/components/ui";
import { archivePlatformFrame } from "@/features/frames/actions";
import { ArchiveFrameButton } from "@/features/frames/FrameForms";
import { frameMeta, slotsOf } from "@/lib/server/frames";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Snap2Snap frames" };

export default async function AdminFramesPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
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
  return (
    <>
      <PageHeader
        title="Snap2Snap frames"
        description="Frames the Snap2Snap team publishes for businesses. Each business can still turn a frame off or limit it to some photoboxes."
        actions={<ButtonLink href="/admin/frames/new">+ New frame</ButtonLink>}
      />
      {saved ? (
        <div className="mb-6">
          <FormSuccess message={`“${saved.name}” is published. Photoboxes download it within about 5 minutes.`} />
        </div>
      ) : null}
      <Card>
        <CardTitle>Published ({frames.length})</CardTitle>
        {frames.length ? (
          <div className="grid gap-4 xl:grid-cols-2">
            {frames.map((f) => (
              <FrameCard
                key={f.id}
                frame={f}
                photos={slotsOf(f.slots).length}
                badges={
                  <>
                    <Badge tone="brand">
                      {f.audience === "ALL" ? "Every business" : `${f.audienceOrgs.length} business${f.audienceOrgs.length === 1 ? "" : "es"}`}
                    </Badge>
                    {off.get(f.id) ? <Badge tone="zinc">Off at {off.get(f.id)}</Badge> : null}
                  </>
                }
              >
                {f.audience === "SELECTED" ? (
                  <p className="text-xs text-muted">{f.audienceOrgs.map((a) => a.organization.name).join(", ")}</p>
                ) : null}
                <div className="mt-auto flex items-center gap-3">
                  <ButtonLink href={`/admin/frames/${f.id}`} variant="secondary" className="px-3 py-1.5 text-xs">
                    Edit
                  </ButtonLink>
                  <ArchiveFrameButton action={archivePlatformFrame.bind(null, f.id)} name={f.name} />
                </div>
              </FrameCard>
            ))}
          </div>
        ) : (
          <EmptyState title="No frames published yet">Upload a PNG with transparent holes for the photos to offer it to businesses.</EmptyState>
        )}
      </Card>
    </>
  );
}
