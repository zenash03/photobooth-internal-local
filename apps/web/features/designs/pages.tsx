import "server-only";
import {
  blankDesign,
  FRAME_FORMATS,
  FRAME_SIZES,
  parseDesignDoc,
  type FrameFormatName,
} from "@snap2snap/contracts";
import { getPrisma } from "@snap2snap/database";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, Card, EmptyState, PageHeader, timeAgo } from "@/components/ui";
import { designFileUrl, designOwner } from "@/lib/server/designs";
import { formatName } from "@/lib/server/frames";
import { archiveDesign, duplicateDesign } from "./actions";
import { DesignListActions } from "./DesignListActions";
import { DesignerLoader } from "./DesignerLoader";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const FORMAT_CARDS: Array<{ format: FrameFormatName; title: string; body: string }> = [
  { format: "strip", title: "Strip, cut", body: "One 2×6 strip design, printed twice and cut in half." },
  { format: "strip-pair", title: "Two strips, cut", body: "A 4×6 sheet with a different strip on each half, cut in the middle." },
  { format: "postcard", title: "Postcard, no cut", body: "The whole 4×6 sheet, printed once." },
];

const FORMAT_SHORT: Record<FrameFormatName, string> = { strip: "Strip", "strip-pair": "Two strips", postcard: "Postcard" };

function NotAllowed({ message }: { message: string }) {
  return (
    <>
      <PageHeader eyebrow="Frames" title="Frame designer" />
      <Card>{message}</Card>
    </>
  );
}

/** Drafts list + "start a new design". */
export async function DesignsListPage({ slug }: { slug: string | null }) {
  const r = await designOwner(slug);
  if (!r.ok) return <NotAllowed message={r.error} />;
  const { owner } = r;
  const designs = await getPrisma().frameDesign.findMany({
    where: { organizationId: owner.organizationId, archivedAt: null },
    select: { id: true, name: true, format: true, updatedAt: true, frameId: true },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return (
    <>
      <PageHeader
        eyebrow="Frames"
        title="Frame designer"
        description="Design a frame right here: pick the print type and collage, add text, icons, shapes and your own pictures. Drafts are saved in the cloud; use one as a frame when it's ready."
        actions={<ButtonLink href={owner.framesPath} variant="secondary">Back to frames</ButtonLink>}
      />
      <h2 className="mb-3 text-sm font-semibold text-ink">Start a new design</h2>
      <div className="mb-8 grid gap-3 sm:grid-cols-3">
        {FORMAT_CARDS.map((c) => (
          <Link
            key={c.format}
            href={`${owner.designsPath}/new?format=${c.format}`}
            data-testid={`new-${c.format}`}
            className="rounded-2xl bg-white p-4 ring-1 ring-line transition hover:ring-2 hover:ring-brand"
          >
            <span className="block text-base font-semibold text-ink">{c.title}</span>
            <span className="mt-1 block text-sm text-muted">{c.body}</span>
            <span className="mt-2 block text-xs text-muted">
              {FRAME_SIZES[c.format].width}×{FRAME_SIZES[c.format].height} px
            </span>
          </Link>
        ))}
      </div>
      <h2 className="mb-3 text-sm font-semibold text-ink">Your drafts</h2>
      {designs.length === 0 ? (
        <EmptyState title="No drafts yet">Start a design above. It is saved here as a draft until you use it as a frame.</EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" data-testid="draft-list">
          {designs.map((d) => (
            <div key={d.id} className="rounded-2xl bg-white p-3 ring-1 ring-line" data-testid="draft">
              <Link href={`${owner.designsPath}/${d.id}`} className="block">
                <div className="flex h-44 items-center justify-center rounded-xl bg-cream">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private draft thumbnail */}
                  <img src={designFileUrl(d.id, "thumb.jpg", d.updatedAt)} alt="" className="max-h-40 rounded shadow-sm" loading="lazy" />
                </div>
                <span className="mt-2 block truncate text-sm font-semibold text-ink">{d.name}</span>
              </Link>
              <span className="block text-xs text-muted">
                {FORMAT_SHORT[formatName(d.format)]} · edited {timeAgo(d.updatedAt)}
                {d.frameId ? " · used as frame" : ""}
              </span>
              <DesignListActions
                editHref={`${owner.designsPath}/${d.id}`}
                archive={archiveDesign.bind(null, slug, d.id)}
                duplicate={duplicateDesign.bind(null, slug, d.id)}
                designsPath={owner.designsPath}
              />
            </div>
          ))}
        </div>
      )}
    </>
  );
}

/** The editor, for a saved draft (id) or a new one (format from the URL). */
export async function DesignEditorPage({ slug, id, format }: { slug: string | null; id: string | null; format?: string | undefined }) {
  const r = await designOwner(slug);
  if (!r.ok) return <NotAllowed message={r.error} />;
  const { owner } = r;
  const db = getPrisma();
  let name = "Untitled design";
  let doc = blankDesign((FRAME_FORMATS as readonly string[]).includes(format ?? "") ? (format as FrameFormatName) : "strip");
  let frameId: string | null = null;
  if (id !== null) {
    if (!UUID.test(id)) notFound();
    const row = await db.frameDesign.findFirst({
      where: { id, organizationId: owner.organizationId, archivedAt: null },
      select: { name: true, document: true, frameId: true, frame: { select: { archivedAt: true } } },
    });
    if (!row) notFound();
    const parsed = parseDesignDoc(row.document);
    if (!parsed.ok) {
      return <NotAllowed message={`This draft can't be opened: ${parsed.error}`} />;
    }
    name = row.name;
    doc = parsed.doc;
    frameId = row.frameId && !row.frame?.archivedAt ? row.frameId : null;
  }
  const assets = await db.designAsset.findMany({
    where: { organizationId: owner.organizationId },
    select: { id: true, name: true, width: true, height: true, mimeType: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <DesignerLoader
      slug={slug}
      designId={id}
      name={name}
      doc={doc}
      assets={assets}
      designsPath={owner.designsPath}
      framesPath={owner.framesPath}
      frameId={frameId}
    />
  );
}
