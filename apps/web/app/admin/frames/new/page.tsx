import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { PageHeader } from "@/components/ui";
import { savePlatformFrame } from "@/features/frames/actions";
import { FrameEditor } from "@/features/frames/FrameEditor";
import { categorySuggestions } from "@/lib/server/frames";
import { requirePlatformAdmin } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "New Snap2Snap frame" };

/** Auth + uncached Prisma; cannot be an instant segment. */
export const instant = false;

export default async function NewPlatformFramePage() {
  await requirePlatformAdmin();
  const [orgs, suggestions] = await Promise.all([
    getPrisma().organization.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    categorySuggestions({ organizationId: null }),
  ]);
  return (
    <>
      <PageHeader eyebrow="Snap2Snap frames" title="New frame" description="Publish a frame for every business or only some. Businesses can turn it off for their photoboxes." />
      <FrameEditor
        save={savePlatformFrame.bind(null, null)}
        cancelHref="/admin/frames"
        target={{ kind: "audience", options: orgs, audience: "ALL", selected: [] }}
        categorySuggestions={suggestions}
      />
    </>
  );
}
