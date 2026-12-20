import type { Metadata } from "next";
import { getPrisma } from "@memori-abadi/database";
import { Card, PageHeader } from "@/components/ui";
import { saveTenantFrame } from "@/features/frames/actions";
import { FrameEditor } from "@/features/frames/FrameEditor";
import { categorySuggestions, framesAvailableTo } from "@/lib/server/frames";
import { canManage, requireTenant } from "@/lib/server/tenant";

export const metadata: Metadata = { title: "New frame" };
export const instant = false;

export default async function NewFramePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) {
    return (
      <>
        <PageHeader title="New frame" />
        <Card>Only owners and admins can upload frames.</Card>
      </>
    );
  }
  const [photoboxes, suggestions] = await Promise.all([
    getPrisma().photobox.findMany({ where: { organizationId: ctx.tenant.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    categorySuggestions(framesAvailableTo(ctx.tenant.id)),
  ]);
  return (
    <>
      <PageHeader
        eyebrow="Frames"
        title="New frame"
        description="Upload a PNG with transparent holes where the photos go. We find the holes for you; adjust the photo boxes, name it and choose the photoboxes."
      />
      <FrameEditor
        save={saveTenantFrame.bind(null, slug, null)}
        cancelHref={`/t/${slug}/frames`}
        target={{ kind: "photoboxes", options: photoboxes, selected: [] }}
        categorySuggestions={suggestions}
      />
    </>
  );
}
