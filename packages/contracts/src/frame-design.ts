import { z } from "zod";
import { checkSlots, FRAME_FORMATS, FRAME_SIZES, slotArea, type FrameFormatName, type FrameSlot } from "./frames";

/**
 * Frame designer: a frame drawn on the website (background, shapes, text, icons, pictures and photo
 * boxes) instead of uploaded as a finished PNG. Saved as a draft document; "Use as frame" renders it
 * to the same PNG + photo boxes an upload gives, so booths need nothing new.
 *
 * Coordinates are print pixels of the whole sheet (FRAME_SIZES). Elements are listed bottom → top.
 * Guest photos sit above the background and every element marked `behindPhotos`, and below the rest.
 */

export const DESIGN_DOC_VERSION = 1 as const;
export const MAX_DESIGN_ELEMENTS = 150;
export const MAX_DESIGN_TEXT = 300;
/** Saved document JSON (pictures are referenced by id, never inlined). */
export const MAX_DESIGN_DOC_BYTES = 512 * 1024;

/** Uploaded pictures (PNG with transparency, JPEG, WebP). */
export const DESIGN_ASSET_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type DesignAssetType = (typeof DESIGN_ASSET_TYPES)[number];
export const MAX_DESIGN_ASSET_BYTES = 10 * 1024 * 1024;
/** Longest side kept for an upload; bigger pictures are scaled down in the browser first. */
export const MAX_DESIGN_ASSET_SIDE = 3600;
export const MAX_DESIGN_ASSETS_PER_OWNER = 300;

// ---------------------------------------------------------------------------
// Fonts (OFL fonts bundled with the website; the key is stored, the family is drawn)
// ---------------------------------------------------------------------------

export const DESIGN_FONTS = {
  poppins: { label: "Poppins", family: "Poppins" },
  playfair: { label: "Playfair Display", family: "Playfair Display" },
  bebas: { label: "Bebas Neue", family: "Bebas Neue" },
  pacifico: { label: "Pacifico", family: "Pacifico" },
  dancing: { label: "Dancing Script", family: "Dancing Script" },
  serif: { label: "Georgia", family: "Georgia, serif" },
  mono: { label: "Courier", family: "'Courier New', monospace" },
} as const;
export type DesignFontKey = keyof typeof DESIGN_FONTS;
const FONT_KEYS = Object.keys(DESIGN_FONTS) as [DesignFontKey, ...DesignFontKey[]];

// ---------------------------------------------------------------------------
// Built-in icons (Lucide, ISC licence). Names only here; the SVGs live in the editor bundle.
// ---------------------------------------------------------------------------

export const DESIGN_ICONS = [
  "Heart", "Star", "Sparkles", "Sun", "Moon", "Cloud", "Snowflake", "Flower", "Flower2", "Leaf",
  "TreePine", "Gift", "PartyPopper", "Cake", "CakeSlice", "Balloon", "Crown", "Gem", "Music", "Music2",
  "Camera", "Aperture", "Image", "Smile", "Laugh", "SmilePlus", "ThumbsUp", "HandHeart", "Coffee", "CupSoda",
  "Pizza", "IceCreamCone", "Cherry", "Citrus", "Wine", "Martini", "Beer", "GraduationCap", "Briefcase", "Plane",
  "MapPin", "House", "Church", "Baby", "Dog", "Cat", "Bird", "Fish", "Rabbit", "Turtle",
  "Zap", "Flame", "Rainbow", "Umbrella", "Palmtree", "Mountain", "Waves", "Anchor", "Bike", "Car",
  "Trophy", "Medal", "Award", "Rocket", "Ghost", "Skull", "Candy", "Lollipop", "Cookie", "Drama",
] as const;
export type DesignIconName = (typeof DESIGN_ICONS)[number];

// ---------------------------------------------------------------------------
// Document
// ---------------------------------------------------------------------------

const COLOR = /^#[0-9a-fA-F]{6}$/;
const color = z.string().regex(COLOR, "Colour must be #RRGGBB");
const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
const coord = z.number().finite().min(-5000).max(10000);
const size = z.number().finite().min(1).max(10000);

/** Picture adjustments (Canva-style sliders). 0 = unchanged. */
export const designFiltersSchema = z.object({
  brightness: z.number().min(-100).max(100).default(0),
  contrast: z.number().min(-100).max(100).default(0),
  saturation: z.number().min(-100).max(100).default(0),
  blur: z.number().min(0).max(40).default(0),
  grayscale: z.boolean().default(false),
});
export type DesignFilters = z.infer<typeof designFiltersSchema>;
export const NO_FILTERS: DesignFilters = { brightness: 0, contrast: 0, saturation: 0, blur: 0, grayscale: false };
export const hasFilters = (f: DesignFilters | undefined) =>
  Boolean(f && (f.brightness || f.contrast || f.saturation || f.blur || f.grayscale));

const base = {
  id,
  x: coord,
  y: coord,
  width: size,
  height: size,
  rotation: z.number().finite().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  /** Drawn under the guest photos (e.g. a white card that shows as a photo border). */
  behindPhotos: z.boolean().default(false),
  locked: z.boolean().default(false),
  hidden: z.boolean().default(false),
};

export const SHAPES = ["rect", "ellipse", "triangle", "star", "heart", "line"] as const;
export type DesignShapeKind = (typeof SHAPES)[number];

const shapeSchema = z.object({
  ...base,
  type: z.literal("shape"),
  shape: z.enum(SHAPES),
  fill: color.nullable(),
  stroke: color.nullable(),
  strokeWidth: z.number().min(0).max(200).default(0),
  /** rect only, in print pixels. */
  cornerRadius: z.number().min(0).max(2000).default(0),
});

const textSchema = z.object({
  ...base,
  type: z.literal("text"),
  text: z.string().max(MAX_DESIGN_TEXT),
  font: z.enum(FONT_KEYS),
  fontSize: z.number().min(8).max(600),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  fill: color,
  align: z.enum(["left", "center", "right"]).default("center"),
  letterSpacing: z.number().min(-20).max(200).default(0),
  stroke: color.nullable().default(null),
  strokeWidth: z.number().min(0).max(40).default(0),
});

const iconSchema = z.object({
  ...base,
  type: z.literal("icon"),
  icon: z.enum(DESIGN_ICONS),
  color,
  /** Lucide line width (viewBox 24). */
  lineWidth: z.number().min(0.5).max(4).default(2),
});

const imageSchema = z.object({
  ...base,
  type: z.literal("image"),
  assetId: z.string().uuid(),
  filters: designFiltersSchema.default(NO_FILTERS),
});

export const designElementSchema = z.discriminatedUnion("type", [shapeSchema, textSchema, iconSchema, imageSchema]);
export type DesignElement = z.infer<typeof designElementSchema>;
export type DesignShape = z.infer<typeof shapeSchema>;
export type DesignText = z.infer<typeof textSchema>;
export type DesignIcon = z.infer<typeof iconSchema>;
export type DesignImage = z.infer<typeof imageSchema>;

const slotSchema = z.object({ x: z.number().int(), y: z.number().int(), width: z.number().int(), height: z.number().int() });

export const designBackgroundSchema = z.object({
  color,
  /** Optional picture covering the whole sheet (cropped to fill). */
  image: z.object({ assetId: z.string().uuid(), filters: designFiltersSchema.default(NO_FILTERS) }).nullable().default(null),
});
export type DesignBackground = z.infer<typeof designBackgroundSchema>;

export const designDocSchema = z.object({
  v: z.literal(DESIGN_DOC_VERSION),
  format: z.enum(FRAME_FORMATS),
  /** Collage preset last applied (photo boxes can be moved after). */
  layoutId: z.string().max(40),
  background: designBackgroundSchema,
  /** Photo boxes in the slot area (the left strip of a pair; the right strip repeats them). */
  slots: z.array(slotSchema).min(1).max(8),
  elements: z.array(designElementSchema).max(MAX_DESIGN_ELEMENTS),
});
export type DesignDoc = z.infer<typeof designDocSchema>;

export type DesignDocCheck = { ok: true; doc: DesignDoc; warnings: string[] } | { ok: false; error: string };

/** Parse + the same photo box rules as uploaded frames. */
export function parseDesignDoc(raw: unknown): DesignDocCheck {
  const parsed = designDocSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: `The design could not be read (${issue?.path.join(".") || "document"}: ${issue?.message ?? "invalid"}).` };
  }
  const doc = parsed.data;
  const ids = new Set<string>();
  for (const e of doc.elements) {
    if (ids.has(e.id)) return { ok: false, error: "Two elements share the same id." };
    ids.add(e.id);
  }
  const slots = checkSlots(doc.format, doc.slots);
  if (slots.problems.length) return { ok: false, error: slots.problems[0]! };
  return { ok: true, doc, warnings: slots.warnings };
}

/** Every uploaded picture the design uses (to check they belong to the same business). */
export function designAssetIds(doc: DesignDoc): string[] {
  const ids = new Set<string>();
  if (doc.background.image) ids.add(doc.background.image.assetId);
  for (const e of doc.elements) if (e.type === "image") ids.add(e.assetId);
  return [...ids];
}

// ---------------------------------------------------------------------------
// Collage presets: how many photos and where (in the slot area)
// ---------------------------------------------------------------------------

export type CollageLayout = { id: string; label: string; photos: number; formats: FrameFormatName[]; slots: FrameSlot[] };

/** Equal boxes in rows × cols inside a box, with gaps; whole pixels. */
function grid(area: { x: number; y: number; width: number; height: number }, rows: number, cols: number, gap: number): FrameSlot[] {
  const w = Math.floor((area.width - gap * (cols - 1)) / cols);
  const h = Math.floor((area.height - gap * (rows - 1)) / rows);
  const out: FrameSlot[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) out.push({ x: area.x + c * (w + gap), y: area.y + r * (h + gap), width: w, height: h });
  }
  return out;
}

const STRIP = { width: 600, height: 1800 };
const CARD = { width: 1200, height: 1800 };
/** Strips: photos in the top part, room for a logo/text at the bottom. */
const stripArea = (bottom: number) => ({ x: 45, y: 45, width: STRIP.width - 90, height: STRIP.height - 45 - bottom });
const cardArea = (bottom: number) => ({ x: 60, y: 60, width: CARD.width - 120, height: CARD.height - 60 - bottom });
const STRIPS: FrameFormatName[] = ["strip", "strip-pair"];

export const COLLAGE_LAYOUTS: CollageLayout[] = [
  { id: "strip-2", label: "2 photos", photos: 2, formats: STRIPS, slots: grid(stripArea(420), 2, 1, 30) },
  { id: "strip-3", label: "3 photos", photos: 3, formats: STRIPS, slots: grid(stripArea(300), 3, 1, 25) },
  { id: "strip-4", label: "4 photos", photos: 4, formats: STRIPS, slots: grid(stripArea(240), 4, 1, 20) },
  { id: "card-1", label: "1 big photo", photos: 1, formats: ["postcard"], slots: grid(cardArea(360), 1, 1, 0) },
  { id: "card-2", label: "2 photos", photos: 2, formats: ["postcard"], slots: grid(cardArea(320), 2, 1, 40) },
  {
    id: "card-3",
    label: "1 big + 2",
    photos: 3,
    formats: ["postcard"],
    slots: (() => {
      const area = cardArea(320);
      const top = { ...area, height: Math.floor(area.height * 0.55) };
      const bottom = { ...area, y: top.y + top.height + 40, height: area.height - top.height - 40 };
      return [...grid(top, 1, 1, 0), ...grid(bottom, 1, 2, 40)];
    })(),
  },
  { id: "card-4", label: "2 × 2 grid", photos: 4, formats: ["postcard"], slots: grid(cardArea(320), 2, 2, 40) },
  { id: "card-6", label: "2 × 3 grid", photos: 6, formats: ["postcard"], slots: grid(cardArea(300), 3, 2, 30) },
];

export const layoutsFor = (format: FrameFormatName) => COLLAGE_LAYOUTS.filter((l) => l.formats.includes(format));
export const defaultLayout = (format: FrameFormatName) => (format === "postcard" ? "card-4" : "strip-3");
export const layoutById = (layoutId: string) => COLLAGE_LAYOUTS.find((l) => l.id === layoutId) ?? null;

/** The photo box positions as drawn on the whole sheet (a pair repeats them on the right strip). */
export function sheetSlots(format: FrameFormatName, slots: FrameSlot[]): FrameSlot[] {
  if (format !== "strip-pair") return slots;
  const shift = slotArea(format).width;
  return [...slots, ...slots.map((s) => ({ ...s, x: s.x + shift }))];
}

export const sheetSize = (format: FrameFormatName) => ({ width: FRAME_SIZES[format].width, height: FRAME_SIZES[format].height });

// ---------------------------------------------------------------------------
// Starter designs
// ---------------------------------------------------------------------------

let seq = 0;
const nid = (p: string) => `${p}${++seq}`;

/** Fresh ids so a starter can be used twice in one session. */
export function withFreshIds(doc: DesignDoc): DesignDoc {
  return { ...doc, elements: doc.elements.map((e) => ({ ...e, id: `${e.type[0]}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}` })) };
}

export function blankDesign(format: FrameFormatName, layoutId = defaultLayout(format)): DesignDoc {
  const layout = layoutById(layoutId) ?? layoutById(defaultLayout(format))!;
  return { v: DESIGN_DOC_VERSION, format, layoutId: layout.id, background: { color: "#ffffff", image: null }, slots: layout.slots, elements: [] };
}

const common = { rotation: 0, opacity: 1, behindPhotos: false, locked: false, hidden: false };
const txt = (t: Omit<DesignText, "type" | "id" | "rotation" | "opacity" | "behindPhotos" | "locked" | "hidden" | "letterSpacing" | "stroke" | "strokeWidth" | "bold" | "italic" | "align"> & Partial<DesignText>): DesignText => ({
  ...common, letterSpacing: 0, stroke: null, strokeWidth: 0, bold: false, italic: false, align: "center", ...t, type: "text", id: nid("t"),
});
const ico = (i: Omit<DesignIcon, "type" | "id" | "rotation" | "opacity" | "behindPhotos" | "locked" | "hidden" | "lineWidth"> & Partial<DesignIcon>): DesignIcon => ({
  ...common, lineWidth: 2, ...i, type: "icon", id: nid("i"),
});
const shp = (s: Omit<DesignShape, "type" | "id" | "rotation" | "opacity" | "behindPhotos" | "locked" | "hidden" | "strokeWidth" | "cornerRadius" | "stroke"> & Partial<DesignShape>): DesignShape => ({
  ...common, stroke: null, strokeWidth: 0, cornerRadius: 0, ...s, type: "shape", id: nid("s"),
});

/** Text centred in the band under the photos of a strip (or the postcard), on the left strip. */
function footer(format: FrameFormatName, slots: FrameSlot[]) {
  const area = slotArea(format);
  const bottom = Math.max(...slots.map((s) => s.y + s.height));
  return { x: 30, width: area.width - 60, top: bottom + 30, height: area.height - bottom - 60 };
}

export type StarterDesign = { id: string; label: string; doc: DesignDoc };

function mirrorForPair(doc: DesignDoc): DesignDoc {
  if (doc.format !== "strip-pair") return doc;
  const shift = slotArea("strip-pair").width;
  const copies = doc.elements.map((e) => ({ ...e, id: `${e.id}r`, x: e.x + shift }));
  return { ...doc, elements: [...doc.elements, ...copies] };
}

export function starterDesigns(format: FrameFormatName): StarterDesign[] {
  const layoutId = defaultLayout(format);
  const slots = layoutById(layoutId)!.slots;
  const f = footer(format, slots);
  const cx = f.x;
  const mid = f.top + f.height / 2;
  const make = (id: string, label: string, bg: string, elements: DesignElement[]): StarterDesign => ({
    id,
    label,
    doc: mirrorForPair({ v: DESIGN_DOC_VERSION, format, layoutId, background: { color: bg, image: null }, slots, elements }),
  });
  const big = format === "postcard" ? 110 : 64;
  const small = format === "postcard" ? 44 : 30;
  const icon = format === "postcard" ? 90 : 60;
  const photoCards = (fill: string, pad: number) =>
    slots.map((s) => shp({ shape: "rect", x: s.x - pad, y: s.y - pad, width: s.width + pad * 2, height: s.height + pad * 2, fill, behindPhotos: true, cornerRadius: 6 }));

  return [
    make("blank", "Blank", "#ffffff", []),
    make("classic", "Classic", "#ffffff", [
      txt({ text: "Our Moments", font: "playfair", fontSize: big, fill: "#1f1a24", x: cx, y: mid - big, width: f.width, height: big * 1.3, italic: true }),
      txt({ text: "12 · 12 · 2026", font: "poppins", fontSize: small, fill: "#6b6470", x: cx, y: mid + big * 0.45, width: f.width, height: small * 1.4, letterSpacing: 4 }),
    ]),
    make("party", "Party", "#ffd23f", [
      ...photoCards("#ffffff", 12),
      ico({ icon: "PartyPopper", color: "#e4572e", x: cx, y: mid - icon / 2 - big * 0.2, width: icon, height: icon }),
      ico({ icon: "Sparkles", color: "#e4572e", x: cx + f.width - icon, y: mid - icon / 2 - big * 0.2, width: icon, height: icon }),
      txt({ text: "LET'S PARTY", font: "bebas", fontSize: big * 1.1, fill: "#1f1a24", x: cx, y: mid - big * 0.75, width: f.width, height: big * 1.3, letterSpacing: 3 }),
    ]),
    make("christmas", "Christmas", "#1d4d3a", [
      ...photoCards("#f7f3e8", 10),
      ico({ icon: "Snowflake", color: "#f7f3e8", x: cx, y: f.top, width: icon, height: icon }),
      ico({ icon: "TreePine", color: "#e9c46a", x: cx + f.width - icon, y: f.top, width: icon, height: icon }),
      txt({ text: "Merry Christmas", font: "pacifico", fontSize: big * 0.9, fill: "#f7f3e8", x: cx, y: mid - big * 0.55, width: f.width, height: big * 1.4 }),
    ]),
    make("wedding", "Wedding", "#f6efe9", [
      ...slots.map((s) => shp({ shape: "rect", x: s.x - 14, y: s.y - 14, width: s.width + 28, height: s.height + 28, fill: null, stroke: "#c9a66b", strokeWidth: 4, behindPhotos: true })),
      ico({ icon: "Heart", color: "#c9a66b", x: cx + f.width / 2 - icon / 2, y: f.top, width: icon, height: icon }),
      txt({ text: "Rina & Budi", font: "dancing", fontSize: big, fill: "#7a5a3a", x: cx, y: f.top + icon, width: f.width, height: big * 1.4 }),
    ]),
    make("dark", "Minimal dark", "#1f1a24", [
      txt({ text: "PHOTOBOOTH", font: "poppins", fontSize: small * 1.2, fill: "#ffffff", bold: true, letterSpacing: 8, x: cx, y: mid - small, width: f.width, height: small * 1.6 }),
      shp({ shape: "line", x: cx + f.width * 0.3, y: mid + small * 0.9, width: f.width * 0.4, height: 1, fill: null, stroke: "#ffffff", strokeWidth: 3 }),
    ]),
  ];
}
