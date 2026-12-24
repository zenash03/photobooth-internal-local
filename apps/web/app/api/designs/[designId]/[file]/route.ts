import { getPrisma } from "@snap2snap/database";
import { viewerMayOpen } from "@/lib/server/designs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A draft's thumb.jpg (drafts list) or export.png (the print PNG handed to the frame form). */
export async function GET(_request: Request, { params }: { params: Promise<{ designId: string; file: string }> }): Promise<Response> {
  const { designId, file } = await params;
  if (!UUID.test(designId) || (file !== "thumb.jpg" && file !== "export.png")) return new Response("Not found", { status: 404 });
  const design = await getPrisma().frameDesign.findFirst({
    where: { id: designId, archivedAt: null },
    select: { organizationId: true, thumbnail: file === "thumb.jpg", exportPng: file === "export.png" },
  });
  if (!design || !(await viewerMayOpen(design.organizationId))) return new Response("Not found", { status: 404 });
  const data = file === "thumb.jpg" ? design.thumbnail : design.exportPng;
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(data), {
    headers: {
      "Content-Type": file === "thumb.jpg" ? "image/jpeg" : "image/png",
      // URLs carry ?v=<updatedAt>, so a saved change is a new URL.
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
