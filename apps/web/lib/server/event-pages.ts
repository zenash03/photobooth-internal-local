import "server-only";
import { dateToWibLocal, eventStatus } from "@memori-abadi/contracts";
import { getPrisma } from "@memori-abadi/database";
import type { EventFormOptions } from "@/features/events/EventForm";
import type { EventInput } from "@/features/events/actions";
import { framePreviewUrl } from "@/components/frames";
import { looksOf } from "./booth-look-pages";
import { framesAvailableTo } from "./frames";

const FORMAT_LABEL = { STRIP: "Strip", STRIP_PAIR: "Two strips", POSTCARD: "Postcard" } as const;

/** What the event form can choose from: this business's photoboxes, the frames it can use, its looks. */
export async function eventFormOptions(organizationId: string): Promise<EventFormOptions> {
  const db = getPrisma();
  const [photoboxes, frames, looks] = await Promise.all([
    db.photobox.findMany({ where: { organizationId }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.frame.findMany({
      where: framesAvailableTo(organizationId),
      select: { id: true, name: true, version: true, format: true, organizationId: true },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 300,
    }),
    looksOf(organizationId),
  ]);
  return {
    photoboxes,
    frames: frames.map((f) => ({ id: f.id, name: f.name, previewUrl: framePreviewUrl(f), formatLabel: FORMAT_LABEL[f.format], staff: f.organizationId === null })),
    looks: looks.map((l) => ({ id: l.id, name: l.name, doc: l.doc, isDefault: l.isDefault })),
  };
}

/** A new event starts tomorrow 10:00 and ends 22:00 (WIB). */
export function newEventInput(now = new Date()): EventInput {
  const tomorrow = dateToWibLocal(new Date(now.getTime() + 86_400_000)).slice(0, 10);
  return { name: "", startsAt: `${tomorrow}T10:00`, endsAt: `${tomorrow}T22:00`, photoboxIds: [], frameIds: [], boothThemeId: null };
}

export async function eventForEdit(organizationId: string, id: string) {
  const e = await getPrisma().event.findFirst({
    where: { id, organizationId },
    select: { id: true, name: true, startsAt: true, endsAt: true, photoboxIds: true, boothThemeId: true, frames: { select: { frameId: true }, orderBy: { position: "asc" } } },
  });
  if (!e) return null;
  const input: EventInput = {
    name: e.name,
    startsAt: dateToWibLocal(e.startsAt),
    endsAt: dateToWibLocal(e.endsAt),
    photoboxIds: e.photoboxIds,
    frameIds: e.frames.map((f) => f.frameId),
    boothThemeId: e.boothThemeId,
  };
  return { id: e.id, name: e.name, status: eventStatus(e, new Date()), input };
}

export async function eventsOf(organizationId: string) {
  const rows = await getPrisma().event.findMany({
    where: { organizationId },
    select: {
      id: true,
      name: true,
      startsAt: true,
      endsAt: true,
      photoboxIds: true,
      boothTheme: { select: { name: true } },
      frames: { select: { frame: { select: { id: true, name: true, version: true, archivedAt: true } } }, orderBy: { position: "asc" } },
    },
    orderBy: { startsAt: "asc" },
    take: 200,
  });
  const now = new Date();
  return rows.map((r) => ({ ...r, status: eventStatus(r, now), frames: r.frames.map((f) => f.frame).filter((f) => !f.archivedAt) }));
}

