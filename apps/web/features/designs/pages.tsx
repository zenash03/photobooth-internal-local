import "server-only";
import {
  blankDesign,
  designAssetIds,
  FRAME_FORMATS,
  FRAME_SIZES,
  parseDesignDoc,
  type FrameFormatName,
} from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ButtonLink, Card, EmptyState, PageHeader, timeAgo } from "@/components/ui";
import { designFileUrl, designOwner } from "@/lib/server/designs";
import { formatName } from "@/lib/server/frames";
import { archiveDesign, duplicateDesign, type SavedTemplate } from "./actions";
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

/** Outline of the paper for each print type: a strip, a sheet cut in two, a whole sheet. */
function FormatSketch({ format }: { format: FrameFormatName }) {
  const strip = format === "strip";
  return (
    <svg viewBox="0 0 40 60" className="h-16 w-11 shrink-0 text-ink" fill="none" stroke="currentColor" aria-hidden>
      {strip ? <rect x="12.5" y="0.5" width="15" height="59" /> : <rect x="0.5" y="0.5" width="39" height="59" />}
      {format === "strip-pair" ? <line x1="20" y1="0" x2="20" y2="60" strokeDasharray="2 2" /> : null}
      {(strip ? [15] : format === "strip-pair" ? [3, 23] : [4]).map((x) =>
        [0, 1, 2].map((r) => (
          <rect key={`${x}-${r}`} x={x + 0.5} y={4.5 + r * 15} width={strip || format === "strip-pair" ? 13 : 31} height="11" className="text-line-strong" stroke="currentColor" />
        )),
      )}
    </svg>
  );
}

/** Drafts list + "start a new design". */
export async function DesignsListPage({ slug }: { slug: string | null }) {
  const r = await designOwner(slug);
  if (!r.ok) return <NotAllowed message={r.error} />;
  const { owner } = r;
  const designs = await getPrisma().frameDesign.findMany({
    where: { organizationId: owner.organizationId, archivedAt: null, isTemplate: false },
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
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl text-ink">Start a new design</h2>
        <span className="label">Pick the paper first</span>
      </div>
      <div className="mb-10 grid border-t border-l border-line sm:grid-cols-3">
        {FORMAT_CARDS.map((c) => (
          <Link
            key={c.format}
            href={`${owner.designsPath}/new?format=${c.format}`}
            data-testid={`new-${c.format}`}
            className="group flex gap-4 border-r border-b border-line bg-paper p-4 transition-colors hover:bg-cream-200"
          >
            <FormatSketch format={c.format} />
            <span className="min-w-0">
              <span className="block font-display text-base text-ink group-hover:underline group-hover:underline-offset-4">{c.title}</span>
              <span className="mt-1 block text-sm text-muted">{c.body}</span>
              <span className="num mt-2 block text-xs text-ink">
                {FRAME_SIZES[c.format].width}×{FRAME_SIZES[c.format].height} px
              </span>
            </span>
          </Link>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl text-ink">
          Your drafts <span className="num text-sm font-normal text-muted">({designs.length})</span>
        </h2>
        <span className="label">Last edited first</span>
      </div>
      {designs.length === 0 ? (
        <div className="border border-dashed border-line-strong bg-paper">
          <EmptyState title="No drafts yet">Start a design above. It is saved here as a draft until you use it as a frame.</EmptyState>
        </div>
      ) : (
        <div className="grid grid-cols-2 border-t border-l border-line sm:grid-cols-3 lg:grid-cols-5" data-testid="draft-list">
          {designs.map((d, i) => (
            <div key={d.id} className="flex flex-col border-r border-b border-line bg-paper p-3" data-testid="draft">
              <Link href={`${owner.designsPath}/${d.id}`} className="block">
                <div className="flex h-44 items-center justify-center border border-line bg-cream-200">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private draft thumbnail */}
                  <img src={designFileUrl(d.id, "thumb.jpg", d.updatedAt)} alt="" className="max-h-40 ring-1 ring-ink/15" loading="lazy" />
                </div>
                <span className="mt-2 flex items-baseline justify-between gap-2 border-b border-line pb-1">
                  <span className="num text-xs font-semibold text-ink">D-{String(i + 1).padStart(2, "0")}</span>
                  <span className="label truncate">{FORMAT_SHORT[formatName(d.format)]}</span>
                </span>
                <span className="mt-1.5 block truncate font-display text-sm text-ink">{d.name}</span>
              </Link>
              <span className="block text-xs text-muted">
                Edited {timeAgo(d.updatedAt)}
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
      where: { id, organizationId: owner.organizationId, archivedAt: null, isTemplate: false },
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
  const templateRows = await db.frameDesign.findMany({
    where: {
      isTemplate: true,
      archivedAt: null,
      OR: owner.organizationId === null ? [{ organizationId: null }] : [{ organizationId: owner.organizationId }, { organizationId: null }],
    },
    select: { id: true, name: true, document: true, organizationId: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
    take: 120,
  });
  const templates: SavedTemplate[] = templateRows.flatMap((t) => {
    const p = parseDesignDoc(t.document);
    if (!p.ok) return [];
    return [{ id: t.id, name: t.name, format: p.doc.format, doc: p.doc, mine: t.organizationId === owner.organizationId, thumbUrl: designFileUrl(t.id, "thumb.jpg", t.updatedAt) }];
  });
  // Staff templates may use staff pictures: offer those to the editor too (read-only, not in Uploads).
  const sharedAssetIds = owner.organizationId === null ? [] : [...new Set(templates.filter((t) => !t.mine).flatMap((t) => designAssetIds(t.doc)))];
  const assets = await db.designAsset.findMany({
    where: { organizationId: owner.organizationId },
    select: { id: true, name: true, width: true, height: true, mimeType: true },
    orderBy: { createdAt: "desc" },
  });
  // Pictures from staff templates, plus any already used in this design that aren't the business's own.
  const extraIds = [...new Set([...sharedAssetIds, ...designAssetIds(doc)])].filter((x) => !assets.some((a) => a.id === x));
  const sharedAssets = extraIds.length
    ? await db.designAsset.findMany({ where: { id: { in: extraIds }, organizationId: null }, select: { id: true, name: true, width: true, height: true, mimeType: true } })
    : [];
  return (
    <DesignerLoader
      slug={slug}
      designId={id}
      name={name}
      doc={doc}
      assets={assets}
      sharedAssets={sharedAssets}
      templates={templates}
      designsPath={owner.designsPath}
      framesPath={owner.framesPath}
      frameId={frameId}
    />
  );
}
