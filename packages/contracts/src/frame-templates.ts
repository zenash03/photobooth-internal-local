import {
  DESIGN_DOC_VERSION,
  defaultLayout,
  layoutById,
  type DesignDoc,
  type DesignElement,
  type DesignFontKey,
  type DesignIconName,
  type DesignShape,
  type DesignShapeKind,
} from "./frame-design";
import { slotArea, type FrameFormatName, type FrameSlot } from "./frames";

/**
 * Built-in templates for the frame designer, grouped by occasion. Each one is drawn for the
 * collage the designer has chosen (any number of photos), so picking a template never moves the
 * photo boxes: decoration goes in the space under the photos, around them, or behind them.
 */

export const TEMPLATE_CATEGORIES = [
  { id: "basic", label: "Basic" },
  { id: "wedding", label: "Wedding" },
  { id: "birthday", label: "Birthday" },
  { id: "christmas", label: "Christmas" },
  { id: "lebaran", label: "Lebaran & Ramadan" },
  { id: "graduation", label: "Graduation" },
  { id: "party", label: "Party" },
  { id: "company", label: "Company event" },
  { id: "love", label: "Love" },
] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number]["id"];

export type BuiltInTemplate = { id: string; label: string; category: TemplateCategory; doc: DesignDoc };

// ---------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------

type Box = { x: number; y: number; w: number; h: number };
type Ctx = {
  format: FrameFormatName;
  /** Width of the area being decorated: one strip (600) or the postcard (1200). */
  W: number;
  H: number;
  slots: FrameSlot[];
  /** Free space under the photos, for the title. */
  band: Box;
  /** Base sizes for this band. */
  title: number;
  icon: number;
};

const common = { rotation: 0, opacity: 1, behindPhotos: false, locked: false, hidden: false };
let seq = 0;
const nid = (p: string) => `${p}${(++seq).toString(36)}`;
const r = Math.round;

function ctxFor(format: FrameFormatName, slots: FrameSlot[]): Ctx {
  const { width: W, height: H } = slotArea(format);
  const bottom = Math.max(...slots.map((s) => s.y + s.height));
  const band = { x: 30, y: bottom + 20, w: W - 60, h: Math.max(90, H - bottom - 50) };
  const title = Math.max(28, Math.min(band.h * 0.38, W * 0.12, 140));
  return { format, W, H, slots, band, title, icon: Math.max(30, Math.min(band.h * 0.3, 110)) };
}

/** Rough width of one character per font, for shrinking long words to fit. */
const CHAR: Record<DesignFontKey, number> = { poppins: 0.6, playfair: 0.52, bebas: 0.42, pacifico: 0.58, dancing: 0.46, serif: 0.55, mono: 0.62 };

type Item =
  | {
      kind: "text";
      text: string;
      font: DesignFontKey;
      /** Relative to the band's title size. */
      scale: number;
      fill: string;
      bold?: boolean;
      italic?: boolean;
      spacing?: number;
      stroke?: string;
    }
  | { kind: "icons"; icons: DesignIconName[]; color: string; scale: number; lineWidth?: number };

/** Stack items in the band under the photos, centred, shrinking them if the band is short. */
function stack(c: Ctx, items: Item[], gapScale = 0.18): DesignElement[] {
  const heights = items.map((it) => (it.kind === "text" ? fitSize(c, it) * 1.2 : c.icon * it.scale));
  const gap = c.title * gapScale;
  const total = heights.reduce((a, b) => a + b, 0) + gap * (items.length - 1);
  const k = Math.min(1, (c.band.h * 0.92) / total);
  let y = c.band.y + (c.band.h - total * k) / 2;
  const out: DesignElement[] = [];
  items.forEach((it, i) => {
    const h = heights[i]! * k;
    if (it.kind === "text") {
      const fontSize = r(fitSize(c, it) * k);
      out.push({
        ...common,
        id: nid("t"),
        type: "text",
        text: it.text,
        font: it.font,
        fontSize,
        bold: it.bold ?? false,
        italic: it.italic ?? false,
        fill: it.fill,
        align: "center",
        letterSpacing: it.spacing ?? 0,
        stroke: it.stroke ?? null,
        strokeWidth: it.stroke ? Math.max(1, r(fontSize / 30)) : 0,
        x: c.band.x,
        y: r(y),
        width: c.band.w,
        height: r(h),
      });
    } else {
      const s = r(h);
      const gapX = s * 0.6;
      const rowW = it.icons.length * s + (it.icons.length - 1) * gapX;
      it.icons.forEach((icon, j) =>
        out.push({ ...common, id: nid("i"), type: "icon", icon, color: it.color, lineWidth: it.lineWidth ?? 2, x: r(c.band.x + (c.band.w - rowW) / 2 + j * (s + gapX)), y: r(y), width: s, height: s }),
      );
    }
    y += h + gap * k;
  });
  return out;
}

function fitSize(c: Ctx, it: Extract<Item, { kind: "text" }>): number {
  const want = c.title * it.scale;
  const longest = Math.max(...it.text.split("\n").map((l) => l.length), 1);
  const perChar = CHAR[it.font] * (it.bold ? 1.05 : 1) + (it.spacing ?? 0) / want;
  return Math.max(14, Math.min(want, (c.band.w * 0.96) / (longest * perChar)));
}

function shape(s: Partial<DesignShape> & { shape: DesignShapeKind; x: number; y: number; width: number; height: number }): DesignShape {
  return { ...common, fill: null, stroke: null, strokeWidth: 0, cornerRadius: 0, ...s, id: nid("s"), type: "shape" };
}

/** A card behind each photo: shows as a border around it. */
function cards(c: Ctx, fill: string | null, pad: number, opts: Partial<DesignShape> = {}): DesignShape[] {
  return c.slots.map((s) => shape({ shape: "rect", x: s.x - pad, y: s.y - pad, width: s.width + pad * 2, height: s.height + pad * 2, fill, behindPhotos: true, ...opts }));
}

/** Small seeded random numbers, so a template looks the same every time. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}

/** Pieces scattered over the sheet, under the photos (so they never cover a face). */
function scatter(c: Ctx, seed: number, count: number, make: (x: number, y: number, size: number, i: number) => DesignElement, min = 18, max = 46): DesignElement[] {
  const rand = rng(seed);
  const k = c.W / 600;
  // Keep the title area clear: pieces only land beside it, never on the words.
  const text = { x: c.band.x + c.band.w * 0.08, y: c.band.y, w: c.band.w * 0.84, h: c.band.h };
  const hitsText = (x: number, y: number, size: number) => x + size > text.x && x < text.x + text.w && y + size > text.y && y < text.y + text.h;
  return Array.from({ length: count }, (_, i) => {
    const size = r((min + rand() * (max - min)) * Math.min(k, 1.5));
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 12; tries++) {
      x = r(rand() * (c.W - size));
      y = r(rand() * (c.H - size));
      if (!hitsText(x, y, size)) break;
    }
    if (hitsText(x, y, size)) y = Math.max(0, r(text.y - size - 4));
    return make(x, y, size, i);
  }).map((e) => ({ ...e, behindPhotos: true }));
}

const confettiColors = ["#e4572e", "#ffd23f", "#2e86ab", "#2f9e6b", "#f4a6c1", "#7b5ea7"];

// ---------------------------------------------------------------------------
// The templates
// ---------------------------------------------------------------------------

type Def = { id: string; label: string; category: TemplateCategory; bg: string; build: (c: Ctx) => DesignElement[] };

const DEFS: Def[] = [
  { id: "blank", label: "Blank", category: "basic", bg: "#ffffff", build: () => [] },
  {
    id: "classic",
    label: "Classic",
    category: "basic",
    bg: "#ffffff",
    build: (c) =>
      stack(c, [
        { kind: "text", text: "Our Moments", font: "playfair", scale: 1, fill: "#1f1a24", italic: true },
        { kind: "text", text: "24 · 12 · 2026", font: "poppins", scale: 0.36, fill: "#6b6472", spacing: 4 },
      ]),
  },
  {
    id: "dark",
    label: "Minimal dark",
    category: "basic",
    bg: "#1f1a24",
    build: (c) => [
      ...stack(c, [{ kind: "text", text: "PHOTOBOOTH", font: "poppins", scale: 0.5, fill: "#ffffff", bold: true, spacing: 8 }]),
      shape({ shape: "line", x: r(c.W * 0.35), y: r(c.band.y + c.band.h * 0.72), width: r(c.W * 0.3), height: 6, stroke: "#ffffff", strokeWidth: 3 }),
    ],
  },
  {
    id: "polaroid",
    label: "Polaroid",
    category: "basic",
    bg: "#e9dcc9",
    build: (c) => [
      ...cards(c, "#ffffff", 16),
      ...stack(c, [{ kind: "text", text: "good times", font: "dancing", scale: 1.1, fill: "#5a4632", bold: true }]),
    ],
  },
  {
    id: "film",
    label: "Film strip",
    category: "basic",
    bg: "#151515",
    build: (c) => {
      const holes: DesignElement[] = [];
      const left = Math.min(...c.slots.map((s) => s.x));
      const right = Math.max(...c.slots.map((s) => s.x + s.width));
      const w = Math.max(10, Math.min(20, left - 16));
      for (let y = 20; y + 26 < c.H; y += 90) {
        holes.push(shape({ shape: "rect", x: r((left - w) / 2), y, width: w, height: 26, fill: "#f2f2f2", cornerRadius: 4, behindPhotos: true }));
        holes.push(shape({ shape: "rect", x: r(right + (c.W - right - w) / 2), y, width: w, height: 26, fill: "#f2f2f2", cornerRadius: 4, behindPhotos: true }));
      }
      return [
        ...holes,
        ...stack(c, [
          { kind: "text", text: "PHOTOBOOTH", font: "bebas", scale: 0.9, fill: "#ffffff", spacing: 6 },
          { kind: "text", text: "24.12.2026", font: "mono", scale: 0.3, fill: "#9a9a9a", spacing: 3 },
        ]),
      ];
    },
  },
  {
    id: "wedding",
    label: "Wedding gold",
    category: "wedding",
    bg: "#f6efe9",
    build: (c) => [
      ...cards(c, null, 14, { stroke: "#c9a66b", strokeWidth: 4 }),
      ...stack(c, [
        { kind: "icons", icons: ["Heart"], color: "#c9a66b", scale: 0.8 },
        { kind: "text", text: "Rina & Budi", font: "dancing", scale: 1, fill: "#7a5a3a", bold: true },
        { kind: "text", text: "24 DESEMBER 2026", font: "poppins", scale: 0.28, fill: "#a08560", spacing: 4 },
      ]),
    ],
  },
  {
    id: "floral",
    label: "Floral",
    category: "wedding",
    bg: "#fbeff1",
    build: (c) => [
      ...cards(c, "#ffffff", 10, { cornerRadius: 6 }),
      ...scatter(c, 7, 10, (x, y, s) => ({ ...common, id: nid("i"), type: "icon", icon: "Flower2", color: "#e7a1b4", lineWidth: 1.5, x, y, width: s, height: s }), 40, 80),
      ...stack(c, [
        { kind: "icons", icons: ["Flower", "Heart", "Flower"], color: "#d97a93", scale: 0.6 },
        { kind: "text", text: "Sarah & Dimas", font: "dancing", scale: 1, fill: "#8c4a5c", bold: true },
        { kind: "text", text: "The Wedding", font: "playfair", scale: 0.32, fill: "#b06d80", italic: true, spacing: 2 },
      ]),
    ],
  },
  {
    id: "birthday",
    label: "Happy birthday",
    category: "birthday",
    bg: "#fff4d6",
    build: (c) => [
      ...cards(c, "#ffffff", 12, { cornerRadius: 8 }),
      ...scatter(c, 11, 22, (x, y, s, i) => shape({ shape: i % 3 ? "ellipse" : "star", x, y, width: s, height: s, fill: confettiColors[i % confettiColors.length]! }), 14, 30),
      ...stack(c, [
        { kind: "icons", icons: ["Cake"], color: "#e4572e", scale: 0.8 },
        { kind: "text", text: "Happy Birthday", font: "pacifico", scale: 0.95, fill: "#e4572e" },
        { kind: "text", text: "RINA · 17", font: "poppins", scale: 0.3, fill: "#6b6472", bold: true, spacing: 4 },
      ]),
    ],
  },
  {
    id: "kids",
    label: "Kids party",
    category: "birthday",
    bg: "#8fd3ff",
    build: (c) => [
      ...cards(c, "#ffffff", 12, { cornerRadius: 14 }),
      ...scatter(c, 5, 26, (x, y, s, i) => shape({ shape: (["star", "ellipse", "triangle", "heart"] as const)[i % 4]!, x, y, width: s, height: s, fill: confettiColors[i % confettiColors.length]! }), 16, 36),
      ...stack(c, [
        { kind: "icons", icons: ["Balloon", "Star", "Balloon"], color: "#1f1a24", scale: 0.6 },
        { kind: "text", text: "PARTY TIME!", font: "bebas", scale: 1.1, fill: "#1f1a24", spacing: 3 },
      ]),
    ],
  },
  {
    id: "christmas",
    label: "Christmas",
    category: "christmas",
    bg: "#1d4d3a",
    build: (c) => [
      ...cards(c, "#f7f3e8", 10),
      ...stack(c, [
        { kind: "icons", icons: ["Snowflake", "TreePine", "Snowflake"], color: "#e9c46a", scale: 0.6 },
        { kind: "text", text: "Merry Christmas", font: "pacifico", scale: 0.9, fill: "#f7f3e8" },
      ]),
    ],
  },
  {
    id: "snow",
    label: "Snowy night",
    category: "christmas",
    bg: "#16244a",
    build: (c) => [
      ...scatter(c, 3, 18, (x, y, s) => ({ ...common, id: nid("i"), type: "icon", icon: "Snowflake", color: "#dbe7ff", lineWidth: 1.5, opacity: 0.55, x, y, width: s, height: s }), 24, 60),
      ...cards(c, "#ffffff", 8),
      ...stack(c, [
        { kind: "icons", icons: ["Gift"], color: "#e9c46a", scale: 0.7 },
        { kind: "text", text: "Season's Greetings", font: "playfair", scale: 0.8, fill: "#ffffff", italic: true },
        { kind: "text", text: "CHRISTMAS 2026", font: "poppins", scale: 0.26, fill: "#e9c46a", spacing: 5 },
      ]),
    ],
  },
  {
    id: "lebaran",
    label: "Lebaran",
    category: "lebaran",
    bg: "#0f5132",
    build: (c) => [
      ...cards(c, "#f7e7b4", 10, { cornerRadius: 4 }),
      ...stack(c, [
        { kind: "icons", icons: ["Moon", "Star"], color: "#f7e7b4", scale: 0.6 },
        { kind: "text", text: "Selamat Hari Raya", font: "playfair", scale: 0.8, fill: "#f7e7b4", bold: true },
        { kind: "text", text: "Mohon Maaf Lahir & Batin", font: "poppins", scale: 0.28, fill: "#d8c98f", spacing: 1 },
      ]),
    ],
  },
  {
    id: "ramadan",
    label: "Ramadan night",
    category: "lebaran",
    bg: "#1b1035",
    build: (c) => [
      ...scatter(c, 9, 16, (x, y, s) => shape({ shape: "star", x, y, width: s, height: s, fill: "#e9c46a", opacity: 0.6 }), 10, 24),
      ...cards(c, null, 10, { stroke: "#e9c46a", strokeWidth: 3, cornerRadius: 8 }),
      ...stack(c, [
        { kind: "icons", icons: ["Moon"], color: "#e9c46a", scale: 0.8 },
        { kind: "text", text: "Ramadan Kareem", font: "dancing", scale: 1, fill: "#f3e3b5", bold: true },
      ]),
    ],
  },
  {
    id: "graduation",
    label: "Graduation",
    category: "graduation",
    bg: "#102a43",
    build: (c) => [
      ...cards(c, "#ffffff", 8),
      ...stack(c, [
        { kind: "icons", icons: ["GraduationCap"], color: "#f0b429", scale: 0.8 },
        { kind: "text", text: "CLASS OF 2026", font: "bebas", scale: 1, fill: "#ffffff", spacing: 4 },
        { kind: "text", text: "Universitas Nusantara", font: "poppins", scale: 0.28, fill: "#9fb3c8" },
      ]),
    ],
  },
  {
    id: "party",
    label: "Party",
    category: "party",
    bg: "#ffd23f",
    build: (c) => [
      ...cards(c, "#ffffff", 12),
      ...stack(c, [
        { kind: "icons", icons: ["PartyPopper", "Sparkles"], color: "#e4572e", scale: 0.6 },
        { kind: "text", text: "LET'S PARTY", font: "bebas", scale: 1.1, fill: "#1f1a24", spacing: 3 },
      ]),
    ],
  },
  {
    id: "neon",
    label: "Neon night",
    category: "party",
    bg: "#0d0221",
    build: (c) => [
      ...cards(c, null, 10, { stroke: "#ff2a6d", strokeWidth: 5, cornerRadius: 10 }),
      ...stack(c, [
        { kind: "icons", icons: ["Zap", "Music", "Zap"], color: "#05d9e8", scale: 0.55 },
        { kind: "text", text: "NEON NIGHT", font: "bebas", scale: 1.1, fill: "#05d9e8", spacing: 4, stroke: "#ff2a6d" },
      ]),
    ],
  },
  {
    id: "company",
    label: "Company event",
    category: "company",
    bg: "#ffffff",
    build: (c) => {
      const logoW = r(Math.min(c.band.w * 0.5, 320));
      return [
        shape({ shape: "rect", x: 0, y: r(c.H - 16), width: c.W, height: 16, fill: "#2e86ab" }),
        ...stack(c, [
          { kind: "text", text: "Annual Gathering 2026", font: "poppins", scale: 0.55, fill: "#1f1a24", bold: true },
          { kind: "text", text: "PT Nama Perusahaan", font: "poppins", scale: 0.3, fill: "#2e86ab", spacing: 1 },
        ]),
        shape({ shape: "rect", x: r((c.W - logoW) / 2), y: r(c.band.y + c.band.h - 8 - c.title * 0.5), width: logoW, height: r(c.title * 0.45), fill: null, stroke: "#c9c2b8", strokeWidth: 2, cornerRadius: 6 }),
      ];
    },
  },
  {
    id: "love",
    label: "Love",
    category: "love",
    bg: "#ffe3ea",
    build: (c) => [
      ...scatter(c, 13, 20, (x, y, s) => shape({ shape: "heart", x, y, width: s, height: s, fill: "#ff8fab", opacity: 0.6 }), 18, 44),
      ...cards(c, "#ffffff", 10, { cornerRadius: 8 }),
      ...stack(c, [
        { kind: "icons", icons: ["Heart"], color: "#d6336c", scale: 0.7 },
        { kind: "text", text: "Love you", font: "pacifico", scale: 1, fill: "#d6336c" },
      ]),
    ],
  },
];

/** The right-strip copy of an element keeps the left one's id plus this, so quick edits change both. */
export const MIRROR_SUFFIX = "_R";
export const mirrorId = (id: string) => `${id}${MIRROR_SUFFIX}`;

/** A pair repeats the left strip's decoration on the right strip. */
function mirrorForPair(format: FrameFormatName, elements: DesignElement[]): DesignElement[] {
  if (format !== "strip-pair") return elements;
  const shift = slotArea(format).width;
  return [...elements, ...elements.map((e) => ({ ...e, id: mirrorId(e.id), x: e.x + shift }))];
}

/** Every template, drawn for this print type and collage. */
export function builtInTemplates(format: FrameFormatName, layoutId: string = defaultLayout(format), slots?: FrameSlot[]): BuiltInTemplate[] {
  const layout = layoutById(layoutId);
  const use = slots && slots.length ? slots : (layout && layout.formats.includes(format) ? layout : layoutById(defaultLayout(format))!).slots;
  const usedLayout = slots && slots.length ? layoutId : layout && layout.formats.includes(format) ? layout.id : defaultLayout(format);
  const c = ctxFor(format, use);
  return DEFS.map((d) => ({
    id: d.id,
    label: d.label,
    category: d.category,
    doc: {
      v: DESIGN_DOC_VERSION,
      format,
      layoutId: usedLayout,
      background: { color: d.bg, image: null },
      slots: use,
      elements: mirrorForPair(format, d.build(c)),
    },
  }));
}

/** Kept for older callers: the templates for the default collage. */
export const starterDesigns = (format: FrameFormatName) => builtInTemplates(format);

/** Words in the template (for "quick edit" fields): every text element, top to bottom. */
export function templateTexts(doc: DesignDoc): Array<{ id: string; text: string }> {
  const texts = doc.elements.filter((e) => e.type === "text" && !e.id.endsWith(MIRROR_SUFFIX) && !e.hidden);
  return texts.sort((a, b) => a.y - b.y || a.x - b.x).map((e) => ({ id: e.id, text: e.type === "text" ? e.text : "" }));
}

/** The colours used in the design (background first), for swapping a whole colour at once. */
export function designColors(doc: DesignDoc): string[] {
  const seen = new Map<string, number>();
  const add = (c: string | null | undefined, weight = 1) => {
    if (!c) return;
    const k = c.toLowerCase();
    seen.set(k, (seen.get(k) ?? 0) + weight);
  };
  add(doc.background.color, 1000);
  for (const e of doc.elements) {
    if (e.type === "shape") {
      add(e.fill);
      add(e.stroke);
    } else if (e.type === "text") {
      add(e.fill, 3);
      add(e.stroke);
    } else if (e.type === "icon") add(e.color, 2);
  }
  return [...seen.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 8);
}

/** Replace one colour everywhere (background, shapes, text, icons). */
export function swapColor(doc: DesignDoc, from: string, to: string): DesignDoc {
  const f = from.toLowerCase();
  const sw = <T extends string | null>(c: T): T => (c && c.toLowerCase() === f ? (to as T) : c);
  return {
    ...doc,
    background: { ...doc.background, color: sw(doc.background.color) },
    elements: doc.elements.map((e) => {
      if (e.type === "shape") return { ...e, fill: sw(e.fill), stroke: sw(e.stroke) };
      if (e.type === "text") return { ...e, fill: sw(e.fill), stroke: sw(e.stroke) };
      if (e.type === "icon") return { ...e, color: sw(e.color) };
      return e;
    }),
  };
}
