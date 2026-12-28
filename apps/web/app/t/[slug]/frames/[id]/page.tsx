import { scheduleToInput } from "@memori-abadi/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPrisma } from "@memori-abadi/database";
import { frameOverlayUrl } from "@/components/frames";
import { Card, PageHeader } from "@/components/ui";
import { saveTenantFrame } from "@/features/frames/actions";
import { FrameEditor } from "@/features/frames/FrameEditor";
import { designHandoff } from "@/lib/server/designs";
import { categorySuggestions, formatName, frameMeta, framesAvailableTo, slotsOf } from "@/lib/server/frames";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Edit frame" };
export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditFramePage({ params, searchParams }: { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ design?: string }> }) {
  const [{ slug, id }, sp] = await Promise.all([params, searchParams]);
  const ctx = await requireTenant(slug);
  if (!UUID.test(id)) notFound();
  const db = getPrisma();
  const [frame, photoboxes, suggestions] = await Promise.all([
    db.frame.findFirst({
      where: { id, organizationId: ctx.tenant.id, archivedAt: null },
      select: { ...frameMeta, uses: { where: { organizationId: ctx.tenant.id }, select: { photoboxIds: true } } },
    }),
    db.photobox.findMany({ where: { organizationId: ctx.tenant.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    categorySuggestions(framesAvailableTo(ctx.tenant.id)),
  ]);
  if (!frame) notFound();
  if (!canManage(ctx.role)) {
    return (
      <>
        <PageHeader title={frame.name} />
        <Card>Only owners and admins can change frames.</Card>
      </>
    );
  }
  const fromDesign = await designHandoff(ctx.tenant.id, typeof sp.design === "string" ? sp.design : undefined);
  return (
    <>
      <PageHeader eyebrow="Frames" title={`Edit “${frame.name}”`} description="Changes reach the photoboxes within about 5 minutes." />
      <FrameEditor
        save={saveTenantFrame.bind(null, slug, frame.id)}
        cancelHref={`/t/${slug}/frames`}
        target={{ kind: "photoboxes", options: photoboxes, selected: frame.uses[0]?.photoboxIds ?? [] }}
        categorySuggestions={suggestions}
        {...(fromDesign ? { fromDesign } : {})}
        initial={{
          name: frame.name,
          format: formatName(frame.format),
          slots: slotsOf(frame.slots),
          categories: frame.categories,
          overlayUrl: frameOverlayUrl(frame),
          schedule: scheduleToInput(frame),
        }}
      />
    </>
  );
}
