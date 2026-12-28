import "server-only";
import {
  boothFormat,
  buildFrameSvg,
  categoryCounts,
  checkSlots,
  frameLayout,
  frameScheduledOn,
  frameTemplateId,
  liveEventFor,
  FRAME_FORMATS,
  FRAME_SIZES,
  MAX_FRAME_NAME_LENGTH,
  MAX_FRAME_PNG_BYTES,
  MAX_FRAME_PREVIEW_BYTES,
  normalizeFrameCategories,
  parseSchedule,
  previewSize,
  readPngInfo,
  type DeviceFrame,
  type FrameFormatName,
  type FrameSlot,
} from "@memori-abadi/contracts";
import { FrameFormat, getPrisma, type Prisma } from "@memori-abadi/database";

const NAMES: Record<FrameFormat, FrameFormatName> = {
  [FrameFormat.STRIP]: "strip",
  [FrameFormat.STRIP_PAIR]: "strip-pair",
  [FrameFormat.POSTCARD]: "postcard",
};
export const formatName = (f: FrameFormat): FrameFormatName => NAMES[f];
export const formatEnum = (f: FrameFormatName): FrameFormat =>
  f === "postcard" ? FrameFormat.POSTCARD : f === "strip-pair" ? FrameFormat.STRIP_PAIR : FrameFormat.STRIP;

/** Everything about a frame except the images: list queries must never load the PNG bytes. */
export const frameMeta = {
  id: true,
  organizationId: true,
  name: true,
  format: true,
  slots: true,
  categories: true,
  version: true,
  audience: true,
  availableFrom: true,
  availableUntil: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.FrameSelect;

export const slotsOf = (json: Prisma.JsonValue): FrameSlot[] => (Array.isArray(json) ? (json as FrameSlot[]) : []);

/** Frames a business can use: its own, plus staff frames published to everyone or to it. */
export function framesAvailableTo(organizationId: string): Prisma.FrameWhereInput {
  return {
    archivedAt: null,
    OR: [
      { organizationId },
      { organizationId: null, audience: "ALL" },
      { organizationId: null, audience: "SELECTED", audienceOrgs: { some: { organizationId } } },
    ],
  };
}

/** Category names already used by these frames, A→Z: suggestions in the editor. */
export async function categorySuggestions(where: Prisma.FrameWhereInput): Promise<string[]> {
  const rows = await getPrisma().frame.findMany({ where: { ...where, archivedAt: null }, select: { categories: true }, take: 1000 });
  return categoryCounts(rows).map((c) => c.name);
}

type UseRow = { enabled: boolean; photoboxIds: string[] } | undefined;

/** No FrameUse row = on for every photobox. */
export function frameOnForPhotobox(use: UseRow, photoboxId: string): boolean {
  if (!use) return true;
  if (!use.enabled) return false;
  return use.photoboxIds.length === 0 || use.photoboxIds.includes(photoboxId);
}

/** The event this photobox is in right now (with its frames and look), or null. */
export async function liveEventForPhotobox(box: { id: string; organizationId: string }, now = new Date()) {
  const events = await getPrisma().event.findMany({
    where: { organizationId: box.organizationId, startsAt: { lte: now }, endsAt: { gt: now } },
    select: {
      id: true,
      name: true,
      startsAt: true,
      endsAt: true,
      photoboxIds: true,
      createdAt: true,
      boothThemeId: true,
      frames: { select: { frameId: true, position: true }, orderBy: { position: "asc" } },
    },
  });
  return liveEventFor(events, box.id, now);
}

/**
 * Frames this photobox should show, without image bytes.
 *
 * - During one of its events: only that event's frames (in the event's order), whatever their
 *   schedule or on/off switch says. An event without usable frames leaves the usual frames.
 * - Otherwise: frames that are on for this photobox, inside their schedule, and not kept for the
 *   business's events. Newest first.
 */
export async function framesForPhotobox(box: { id: string; organizationId: string }, now = new Date()) {
  const [frames, event] = await Promise.all([
    getPrisma().frame.findMany({
      where: framesAvailableTo(box.organizationId),
      select: {
        ...frameMeta,
        uses: { where: { organizationId: box.organizationId }, select: { enabled: true, photoboxIds: true } },
        events: { where: { event: { organizationId: box.organizationId } }, select: { eventId: true }, take: 1 },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: 300,
    }),
    liveEventForPhotobox(box, now),
  ]);
  if (event) {
    const byId = new Map(frames.map((f) => [f.id, f]));
    const eventFrames = event.frames.flatMap((ef) => {
      const f = byId.get(ef.frameId);
      return f ? [f] : [];
    });
    if (eventFrames.length) return eventFrames;
  }
  return frames.filter((f) => f.events.length === 0 && frameOnForPhotobox(f.uses[0], box.id) && frameScheduledOn(f, now)).slice(0, 200);
}

export function toDeviceFrame(frame: {
  id: string;
  name: string;
  format: FrameFormat;
  slots: Prisma.JsonValue;
  categories: string[];
  version: number;
  updatedAt: Date;
}): DeviceFrame {
  const sheet = formatName(frame.format);
  const format = boothFormat(sheet);
  const shots = slotsOf(frame.slots).length;
  return {
    id: frame.id,
    templateId: frameTemplateId(frame.id),
    name: frame.name,
    format,
    shots,
    ...frameLayout(format, shots),
    categories: frame.categories,
    version: frame.version,
    updatedAt: frame.updatedAt.toISOString(),
    svgPath: `/api/device/v1/frames/${frame.id}/strip.svg?v=${frame.version}`,
    ...(sheet === "strip-pair" ? { svgBPath: `/api/device/v1/frames/${frame.id}/strip-b.svg?v=${frame.version}` } : {}),
    previewPath: `/api/device/v1/frames/${frame.id}/preview.png?v=${frame.version}`,
  };
}

/** The booth's strip.svg (left / only design) or strip-b.svg (right strip of a two-strip sheet). */
export function frameSvg(frame: { format: FrameFormat; slots: Prisma.JsonValue; overlayPng: Uint8Array }, side: "left" | "right" = "left"): string {
  return buildFrameSvg(formatName(frame.format), slotsOf(frame.slots), Buffer.from(frame.overlayPng).toString("base64"), side);
}

// ---------------------------------------------------------------------------
// Upload checks (server side; the editor runs the same rules first)
// ---------------------------------------------------------------------------

export type FrameInput = {
  name: string;
  format: FrameFormatName;
  slots: FrameSlot[];
  categories: string[];
  availableFrom: Date | null;
  availableUntil: Date | null;
  /** Absent when editing without replacing the picture. */
  overlay: Uint8Array | null;
  preview: Uint8Array | null;
};

export type FrameInputResult = { ok: true; value: FrameInput } | { ok: false; error: string };

async function fileBytes(value: FormDataEntryValue | null): Promise<Uint8Array | null> {
  if (!value || typeof value === "string" || value.size === 0) return null;
  return new Uint8Array(await value.arrayBuffer());
}

/** Reads and checks the editor's form. With `requireImage` false (editing), the PNG is optional. */
export async function readFrameForm(formData: FormData, requireImage: boolean): Promise<FrameInputResult> {
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { ok: false, error: "Give the frame a name." };
  if (name.length > MAX_FRAME_NAME_LENGTH) return { ok: false, error: `Name is too long (max ${MAX_FRAME_NAME_LENGTH}).` };

  const formatRaw = String(formData.get("format") ?? "");
  if (!(FRAME_FORMATS as string[]).includes(formatRaw)) return { ok: false, error: "Choose how the frame is printed." };
  const format = formatRaw as FrameFormatName;

  let slots: unknown;
  try {
    slots = JSON.parse(String(formData.get("slots") ?? ""));
  } catch {
    return { ok: false, error: "Photo boxes are missing." };
  }
  const check = checkSlots(format, slots);
  if (check.problems.length) return { ok: false, error: check.problems.join(" ") };
  const cleanSlots = (slots as FrameSlot[]).map(({ x, y, width, height }) => ({ x, y, width, height }));

  let categories: string[] = [];
  try {
    categories = normalizeFrameCategories(JSON.parse(String(formData.get("categories") ?? "[]")));
  } catch {
    return { ok: false, error: "Categories are not valid. Try again." };
  }

  const schedule = parseSchedule({ from: String(formData.get("availableFrom") ?? ""), until: String(formData.get("availableUntil") ?? "") });
  if (!schedule.ok) return { ok: false, error: schedule.error };

  const overlay = await fileBytes(formData.get("overlay"));
  const preview = await fileBytes(formData.get("preview"));
  if (requireImage && !overlay) return { ok: false, error: "Upload the frame picture (PNG)." };
  if (overlay) {
    if (overlay.byteLength > MAX_FRAME_PNG_BYTES) return { ok: false, error: "The PNG is larger than 8 MB." };
    const info = readPngInfo(overlay);
    const size = FRAME_SIZES[format];
    if (!info) return { ok: false, error: "The frame picture must be a PNG file." };
    if (info.width !== size.width || info.height !== size.height) {
      return {
        ok: false,
        error: `A “${size.label}” picture must be ${size.width}×${size.height} px after resizing (this one is ${info.width}×${info.height}). Upload it again.`,
      };
    }
    if (!info.hasAlpha) {
      return { ok: false, error: "The PNG has no transparency, so it would cover the photos. Export it with transparent holes." };
    }
    if (!preview) return { ok: false, error: "The preview is missing. Try again." };
  }
  if (preview) {
    const info = readPngInfo(preview);
    const want = previewSize(format);
    if (preview.byteLength > MAX_FRAME_PREVIEW_BYTES || !info || info.width !== want.width || info.height !== want.height) {
      return { ok: false, error: "The preview picture is not valid. Try again." };
    }
  }
  return { ok: true, value: { name, format, slots: cleanSlots, categories, availableFrom: schedule.availableFrom, availableUntil: schedule.availableUntil, overlay, preview } };
}
