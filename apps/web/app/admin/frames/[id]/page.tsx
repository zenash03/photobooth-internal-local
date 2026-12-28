import { scheduleToInput } from "@memori-abadi/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPrisma } from "@memori-abadi/database";
import { frameOverlayUrl } from "@/components/frames";
import { PageHeader } from "@/components/ui";
import { savePlatformFrame } from "@/features/frames/actions";
import { FrameEditor } from "@/features/frames/FrameEditor";
import { designHandoff } from "@/lib/server/designs";
import { categorySuggestions, formatName, frameMeta, slotsOf } from "@/lib/server/frames";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "Edit MemoriAbadi frame" };

/** Auth + uncached Prisma; cannot be an instant segment. */
export const instant = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditPlatformFramePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ design?: string }> }) {
  await requirePlatformAdmin();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(id)) notFound();
  const db = getPrisma();
  const [frame, orgs, suggestions] = await Promise.all([
    db.frame.findFirst({ where: { id, organizationId: null, archivedAt: null }, select: { ...frameMeta, audienceOrgs: { select: { organizationId: true } } } }),
    db.organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    categorySuggestions({ organizationId: null }),
  ]);
  if (!frame) notFound();
  const fromDesign = await designHandoff(null, typeof sp.design === "string" ? sp.design : undefined);
  return (
    <>
      <PageHeader eyebrow="MemoriAbadi frames" title={`Edit “${frame.name}”`} description="Changes reach the photoboxes within about 5 minutes." />
      <FrameEditor
        save={savePlatformFrame.bind(null, frame.id)}
        cancelHref="/admin/frames"
        target={{ kind: "audience", options: orgs, audience: frame.audience, selected: frame.audienceOrgs.map((a) => a.organizationId) }}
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
