/**
 * Frames: a transparent PNG drawn over photo slots. The website turns one into the desktop app's
 * SVG template (photobooth-ps templates/<id>/strip.svg + template.json + preview.png), so the booth
 * renders it exactly like a built-in frame. Pure functions only: used by the editor in the browser,
 * by the server, and by tests.
 */

/**
 * How the 4×6 sheet is printed:
 * - "strip": one 2×6 design, printed twice side by side, CUT in the middle (two identical strips).
 * - "strip-pair": a 4×6 design whose left and right halves are two different strips, CUT in the middle.
 * - "postcard": the whole 4×6 sheet, NOT cut.
 * The booth sends cut jobs to the printer queue with the DNP 2-inch cut on (photobooth-ps PrinterOptions).
 */
export type FrameFormatName = "strip" | "strip-pair" | "postcard";

export const FRAME_FORMATS: FrameFormatName[] = ["strip", "strip-pair", "postcard"];

/** Size of the uploaded picture in print pixels at 300 dpi. */
export const FRAME_SIZES: Record<FrameFormatName, { width: number; height: number; label: string; hint: string; cut: boolean }> = {
  strip: { width: 600, height: 1800, label: "Strip, cut", hint: "One 2×6 strip design, printed twice and cut in half", cut: true },
  "strip-pair": { width: 1200, height: 1800, label: "Two strips, cut", hint: "A 4×6 sheet with a different strip on each half, cut in half", cut: true },
  postcard: { width: 1200, height: 1800, label: "Postcard, no cut", hint: "The whole 4×6 sheet, printed once, not cut", cut: false },
};

/** One strip. In a "strip-pair" the photo boxes are placed on the left strip and repeated on the right. */
export const STRIP_SIZE = { width: 600, height: 1800 } as const;

/** Where photo boxes live: the strip for both strip formats, the whole sheet for a postcard. */
export const slotArea = (format: FrameFormatName) => (format === "postcard" ? FRAME_SIZES.postcard : STRIP_SIZE);

/** What the booth calls it: both strip formats are "strip" (cut), the postcard is "postcard" (no cut). */
export const boothFormat = (format: FrameFormatName): "strip" | "postcard" => (format === "postcard" ? "postcard" : "strip");

/** Pictures within 1.5% of the right shape are accepted and scaled to the print size. */
const SHAPE_TOLERANCE = 0.015;

/**
 * Print types a picture of this size can be used for, judged by its shape (any resolution):
 * 1:3 → strip; 2:3 → two strips or postcard. Empty when the shape fits nothing.
 */
export function formatsForImage(width: number, height: number): FrameFormatName[] {
  if (!(width > 0 && height > 0)) return [];
  const ratio = width / height;
  const near = (want: number) => Math.abs(ratio - want) / want <= SHAPE_TOLERANCE;
  if (near(1 / 3)) return ["strip"];
  if (near(2 / 3)) return ["postcard", "strip-pair"];
  return [];
}

/** The desktop app's picker previews are 2/3 of the print size (400×1200 strip, 800×1200 postcard). */
export const FRAME_PREVIEW_SCALE = 2 / 3;
export const MAX_FRAME_SLOTS = 8;
export const MIN_SLOT_SIZE = 60;
/** The desktop app warns when a photo is closer than this to the edge (it may be cut). */
export const FRAME_SAFE_MARGIN = 30;
export const MAX_FRAME_PNG_BYTES = 8 * 1024 * 1024;
export const MAX_FRAME_PREVIEW_BYTES = 2 * 1024 * 1024;
export const MAX_FRAME_NAME_LENGTH = 60;
/** Categories are free tags ("Christmas", "Wedding"); a frame can have several. */
export const MAX_FRAME_CATEGORIES = 6;
export const MAX_FRAME_CATEGORY_LENGTH = 30;

/** Same category whatever the case or spacing: "christmas " and "Christmas" are one. */
export const categoryKey = (c: string) => c.trim().replace(/\s+/g, " ").toLocaleLowerCase("en");

/**
 * Clean a list of categories: trims and collapses spaces, drops empty and duplicate ones (case-insensitive,
 * first spelling wins), cuts each to MAX_FRAME_CATEGORY_LENGTH and the list to MAX_FRAME_CATEGORIES.
 * Anything that is not a string is ignored.
 */
export function normalizeFrameCategories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== "string") continue;
    // No control characters: categories are shown in the booth and on the website.
    const clean = v.replace(/[\u0000-\u001f\u007f]/g, "").trim().replace(/\s+/g, " ").slice(0, MAX_FRAME_CATEGORY_LENGTH).trim();
    const key = categoryKey(clean);
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_FRAME_CATEGORIES) break;
  }
  return out;
}

/** Every category used by these frames, A→Z, with how many frames have it (first spelling wins). */
export function categoryCounts(frames: Array<{ categories: string[] }>): Array<{ name: string; count: number }> {
  const map = new Map<string, { name: string; count: number }>();
  for (const f of frames) {
    for (const c of f.categories) {
      const key = categoryKey(c);
      const row = map.get(key);
      if (row) row.count++;
      else map.set(key, { name: c, count: 1 });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export type FrameSlot = { x: number; y: number; width: number; height: number };

/** The booth's picker preview: 2/3 of a strip (400×1200, the left strip of a pair) or of the postcard (800×1200). */
export function previewSize(format: FrameFormatName) {
  const { width, height } = slotArea(format);
  return { width: Math.round(width * FRAME_PREVIEW_SCALE), height: Math.round(height * FRAME_PREVIEW_SCALE) };
}

/** Same layout ids as the built-in templates, so cloud frames sit next to them in the booth's picker. */
export function frameLayout(format: FrameFormatName, shots: number) {
  return format === "postcard"
    ? { layout: `postcard-${shots}`, layoutName: `Postcard · ${shots} photo${shots === 1 ? "" : "s"}` }
    : { layout: `${shots}-row`, layoutName: `Strip · ${shots} photo${shots === 1 ? "" : "s"}` };
}

/** Template id on the booth: never collides with a built-in folder name. */
export const frameTemplateId = (frameId: string) => `cloud-${frameId}`;

export type SlotCheck = { problems: string[]; warnings: string[] };

/** Problems block saving; warnings are shown to the designer. */
export function checkSlots(format: FrameFormatName, slots: unknown): SlotCheck {
  const { width: W, height: H } = slotArea(format);
  const problems: string[] = [];
  const warnings: string[] = [];
  if (!Array.isArray(slots) || slots.length === 0) return { problems: ["Add at least one photo box."], warnings };
  if (slots.length > MAX_FRAME_SLOTS) problems.push(`At most ${MAX_FRAME_SLOTS} photo boxes.`);

  const valid: FrameSlot[] = [];
  slots.forEach((raw, i) => {
    const n = i + 1;
    const s = raw as Partial<FrameSlot> | null;
    const nums = s && [s.x, s.y, s.width, s.height].every((v) => typeof v === "number" && Number.isInteger(v));
    if (!s || !nums) {
      problems.push(`Photo ${n}: position and size must be whole pixels.`);
      return;
    }
    const slot = s as FrameSlot;
    if (slot.width < MIN_SLOT_SIZE || slot.height < MIN_SLOT_SIZE) {
      problems.push(`Photo ${n} is too small (at least ${MIN_SLOT_SIZE}×${MIN_SLOT_SIZE} px).`);
    }
    if (slot.x < 0 || slot.y < 0 || slot.x + slot.width > W || slot.y + slot.height > H) {
      problems.push(format === "strip-pair" ? `Photo ${n} must stay on the left strip (${W}×${H}).` : `Photo ${n} goes outside the ${W}×${H} frame.`);
    } else if (
      slot.x < FRAME_SAFE_MARGIN ||
      slot.y < FRAME_SAFE_MARGIN ||
      slot.x + slot.width > W - FRAME_SAFE_MARGIN ||
      slot.y + slot.height > H - FRAME_SAFE_MARGIN
    ) {
      warnings.push(`Photo ${n} is within ${FRAME_SAFE_MARGIN} px of the edge and may be cut when printed.`);
    }
    valid.push(slot);
  });

  for (let a = 0; a < valid.length; a++) {
    for (let b = a + 1; b < valid.length; b++) {
      if (overlaps(valid[a]!, valid[b]!)) warnings.push(`Photos ${a + 1} and ${b + 1} overlap.`);
    }
  }
  return { problems, warnings };
}

const overlaps = (a: FrameSlot, b: FrameSlot) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** Reading order: top to bottom, then left to right (rows within ~half a slot count as one row). */
export function sortSlotsReadingOrder(slots: FrameSlot[]): FrameSlot[] {
  return [...slots].sort((a, b) => {
    const rowTolerance = Math.min(a.height, b.height) / 2;
    return Math.abs(a.y - b.y) > rowTolerance ? a.y - b.y : a.x - b.x;
  });
}

// ---------------------------------------------------------------------------
// PNG header
// ---------------------------------------------------------------------------

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export type PngInfo = { width: number; height: number; hasAlpha: boolean };

/** Reads the size and whether the image can be transparent, without decoding it. Null if not a PNG. */
export function readPngInfo(bytes: Uint8Array): PngInfo | null {
  if (bytes.length < 33 || PNG_SIGNATURE.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunkType = (at: number) => String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
  if (chunkType(12) !== "IHDR") return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const colorType = bytes[25]!;
  // 4 = grey + alpha, 6 = RGBA; otherwise a tRNS chunk before the image data adds transparency.
  let hasAlpha = colorType === 4 || colorType === 6;
  let at = 8;
  while (!hasAlpha && at + 8 <= bytes.length) {
    const length = view.getUint32(at);
    const type = chunkType(at + 4);
    if (type === "tRNS") hasAlpha = true;
    if (type === "IDAT" || type === "IEND") break;
    at += 12 + length;
  }
  return { width, height, hasAlpha };
}

// ---------------------------------------------------------------------------
// SVG template
// ---------------------------------------------------------------------------

/**
 * The desktop app's template format: white paper, then one `<rect id="photo-N">` per slot (the app
 * swaps each for the guest's cropped photo), then the PNG on top, so its transparent holes show the
 * photos. Only an embedded data: image, no scripts or external files, so it passes the app's checks.
 */
export function buildFrameSvg(format: FrameFormatName, slots: FrameSlot[], overlayPngBase64: string, side: "left" | "right" = "left"): string {
  const { width: W, height: H } = slotArea(format);
  const sheet = FRAME_SIZES[format];
  if (!/^[A-Za-z0-9+/]+=*$/.test(overlayPngBase64)) throw new Error("overlay must be base64");
  if (side === "right" && format !== "strip-pair") throw new Error("only a strip pair has a right strip");
  // A strip pair embeds the whole 4×6 picture and shifts it, so each strip shows its own half (the SVG clips the rest).
  const imageX = side === "right" ? -STRIP_SIZE.width : 0;
  const rects = slots
    .map(
      (s, i) =>
        `  <rect id="photo-${i + 1}" x="${s.x}" y="${s.y}" width="${s.width}" height="${s.height}" fill="#D9D9D9"/>`,
    )
    .join("\n");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`,
    `  <rect width="${W}" height="${H}" fill="#FFFFFF"/>`,
    rects,
    `  <image x="${imageX}" y="0" width="${sheet.width}" height="${sheet.height}" preserveAspectRatio="none" href="data:image/png;base64,${overlayPngBase64}"/>`,
    `</svg>`,
    "",
  ].join("\n");
}

// ---------------------------------------------------------------------------
// GET /api/device/v1/frames   (Authorization: Bearer <deviceToken>)
// ---------------------------------------------------------------------------

export type DeviceFrame = {
  /** Frame id on the website. */
  id: string;
  /** Use as the booth's template id (folder name, session frameId, frameId in logs). */
  templateId: string;
  name: string;
  /** The booth's format: "strip" (cut) or "postcard" (no cut). A strip pair is a "strip" with `svgBPath`. */
  format: "strip" | "postcard";
  shots: number;
  layout: string;
  layoutName: string;
  /** Free tags such as "Christmas"; the booth groups designs by them. May be empty. */
  categories: string[];
  /** Changes whenever the frame changes: download again when it differs from the cached one. */
  version: number;
  updatedAt: string;
  /** Paths on this server, same Bearer token. */
  svgPath: string;
  /** Two-strip sheets only: the right strip's design (the booth's strip-b.svg). Same photo boxes, cut in half. */
  svgBPath?: string;
  previewPath: string;
};

export type FramesResponse = { frames: DeviceFrame[] };

/** template.json for the booth, same fields as the built-in templates. */
export function frameTemplateJson(frame: Pick<DeviceFrame, "templateId" | "name" | "format" | "shots"> & { categories?: string[] }) {
  const { layout, layoutName } = frameLayout(frame.format, frame.shots);
  return {
    id: frame.templateId,
    name: frame.name,
    shots: frame.shots,
    ...(frame.format === "postcard" ? { format: "postcard" as const } : {}),
    layout,
    layoutName,
    ...(frame.categories?.length ? { categories: frame.categories } : {}),
    preview: "preview.png",
  };
}
