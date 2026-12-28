import { z } from "zod";

/**
 * Booth look: how a business's photoboxes look and talk (colours, fonts, corners, logo, attract
 * background, guest-facing words). Made on the website, sent to the desktop app as an override of
 * its own theme (photobooth-ps apps/desktop/src/theme/types.ts). Pure functions only.
 */

export const BOOTH_THEME_VERSION = 1 as const;

// ---------------------------------------------------------------------------
// Fonts (OFL, files in apps/web/public/booth-fonts, downloaded by the booth)
// ---------------------------------------------------------------------------

export type BoothFontKind = "sans" | "rounded" | "serif" | "display" | "script";

export type BoothFont = {
  label: string;
  family: string;
  kind: BoothFontKind;
  /** Weights shipped in /booth-fonts/<id>-latin-<w>-normal.woff2. */
  weights: number[];
  /** Weight for headlines and big buttons. */
  display: number;
  /** Fit for body text (single-weight display fonts are headline only). */
  body: boolean;
  fallback: string;
};

const SANS = "'Segoe UI', system-ui, sans-serif";
const SERIF = "Georgia, 'Times New Roman', serif";

export const BOOTH_FONTS = {
  poppins: { label: "Poppins", family: "Poppins", kind: "sans", weights: [400, 500, 600, 700, 800], display: 800, body: true, fallback: SANS },
  inter: { label: "Inter", family: "Inter", kind: "sans", weights: [400, 500, 600, 700, 800], display: 800, body: true, fallback: SANS },
  montserrat: { label: "Montserrat", family: "Montserrat", kind: "sans", weights: [400, 500, 600, 800, 900], display: 900, body: true, fallback: SANS },
  "dm-sans": { label: "DM Sans", family: "DM Sans", kind: "sans", weights: [400, 500, 600, 800], display: 800, body: true, fallback: SANS },
  rubik: { label: "Rubik", family: "Rubik", kind: "sans", weights: [400, 500, 600, 800], display: 800, body: true, fallback: SANS },
  nunito: { label: "Nunito", family: "Nunito", kind: "rounded", weights: [400, 600, 800, 900], display: 900, body: true, fallback: SANS },
  quicksand: { label: "Quicksand", family: "Quicksand", kind: "rounded", weights: [400, 500, 600, 700], display: 700, body: true, fallback: SANS },
  fredoka: { label: "Fredoka", family: "Fredoka", kind: "rounded", weights: [400, 500, 600, 700], display: 700, body: true, fallback: SANS },
  "baloo-2": { label: "Baloo 2", family: "Baloo 2", kind: "rounded", weights: [400, 500, 600, 800], display: 800, body: true, fallback: SANS },
  "playfair-display": { label: "Playfair Display", family: "Playfair Display", kind: "serif", weights: [400, 700, 800], display: 800, body: true, fallback: SERIF },
  lora: { label: "Lora", family: "Lora", kind: "serif", weights: [400, 500, 600, 700], display: 700, body: true, fallback: SERIF },
  "bebas-neue": { label: "Bebas Neue", family: "Bebas Neue", kind: "display", weights: [400], display: 400, body: false, fallback: "'Arial Narrow', 'Segoe UI', sans-serif" },
  pacifico: { label: "Pacifico", family: "Pacifico", kind: "script", weights: [400], display: 400, body: false, fallback: "'Segoe Script', cursive" },
} as const satisfies Record<string, BoothFont>;

export type BoothFontId = keyof typeof BOOTH_FONTS;
const FONT_IDS = Object.keys(BOOTH_FONTS) as [BoothFontId, ...BoothFontId[]];
export const boothFontFile = (id: BoothFontId, weight: number) => `${id}-latin-${weight}-normal.woff2`;

/** The weight a font has nearest to the one asked for. */
export function nearestWeight(id: BoothFontId, want: number): number {
  const ws: readonly number[] = BOOTH_FONTS[id].weights;
  return ws.reduce((best, w) => (Math.abs(w - want) < Math.abs(best - want) ? w : best), ws[0]!);
}

// ---------------------------------------------------------------------------
// The document
// ---------------------------------------------------------------------------

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Colour must be #RRGGBB");

export const BOOTH_CORNERS = { square: "Square", soft: "Soft", round: "Round" } as const;
export type BoothCorners = keyof typeof BOOTH_CORNERS;

/** Guest-facing words a business may change. Defaults are the booth's own. */
export const BOOTH_COPY = {
  brandName: { label: "Business name on screen", default: "Photobox", max: 40 },
  attractTitle: { label: "Start screen title", default: "Strike a pose!", max: 60 },
  attractSubtitle: { label: "Start screen subtitle", default: "Tap anywhere to start", max: 80 },
  attractCta: { label: "Start button", default: "Start", max: 24 },
  frameTitle: { label: "Choose a frame (title)", default: "Choose your frame", max: 60 },
  smile: { label: "Capture moment", default: "Smile!", max: 30 },
  printing: { label: "While printing", default: "Printing your photos…", max: 60 },
  thankYou: { label: "Thank you title", default: "Terima kasih!", max: 40 },
  thankYouSubtitle: { label: "Thank you subtitle", default: "Silakan ambil foto Anda", max: 80 },
  backToHome: { label: "Back to start button", default: "Kembali ke beranda", max: 30 },
} as const;
export type BoothCopyKey = keyof typeof BOOTH_COPY;
const COPY_KEYS = Object.keys(BOOTH_COPY) as [BoothCopyKey, ...BoothCopyKey[]];

export const boothColorsSchema = z.object({
  background: hex,
  surface: hex,
  text: hex,
  textMuted: hex,
  primary: hex,
  onPrimary: hex,
  accent: hex,
  onAccent: hex,
  border: hex,
});
export type BoothColors = z.infer<typeof boothColorsSchema>;

const assetRef = z.object({ assetId: z.uuid() }).nullable();

export const boothThemeDocSchema = z.object({
  v: z.literal(BOOTH_THEME_VERSION),
  /** Palette it started from (informational). */
  preset: z.string().max(40),
  colors: boothColorsSchema,
  fonts: z.object({ display: z.enum(FONT_IDS), body: z.enum(FONT_IDS) }),
  corners: z.enum(["square", "soft", "round"]),
  logo: assetRef,
  /** true: show the business name next to the logo (for an icon-only logo or no logo). */
  logoWithName: z.boolean(),
  /** Start-screen background picture. */
  background: assetRef,
  copy: z.object(Object.fromEntries(COPY_KEYS.map((k) => [k, z.string().trim().max(BOOTH_COPY[k].max).optional()])) as Record<BoothCopyKey, z.ZodOptional<z.ZodString>>),
});
export type BoothThemeDoc = z.infer<typeof boothThemeDocSchema>;

export type BoothThemeCheck = { ok: true; doc: BoothThemeDoc; warnings: string[] } | { ok: false; error: string };

export function parseBoothTheme(raw: unknown): BoothThemeCheck {
  const r = boothThemeDocSchema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    return { ok: false, error: i ? `${i.path.join(".") || "theme"}: ${i.message}` : "The look could not be read." };
  }
  if (!BOOTH_FONTS[r.data.fonts.body].body) return { ok: false, error: `${BOOTH_FONTS[r.data.fonts.body].label} is for headlines only. Choose another text font.` };
  const problems = contrastProblems(r.data.colors);
  const blocking = problems.filter((p) => p.blocking);
  if (blocking.length) return { ok: false, error: `${blocking[0]!.message} Use "Fix contrast" or pick other colours.` };
  return { ok: true, doc: r.data, warnings: problems.map((p) => p.message) };
}

export function boothThemeAssetIds(doc: BoothThemeDoc): string[] {
  return [doc.logo?.assetId, doc.background?.assetId].filter((x): x is string => Boolean(x));
}

// ---------------------------------------------------------------------------
// Colour maths (WCAG 2)
// ---------------------------------------------------------------------------

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

export function luminance(h: string): number {
  const [r, g, b] = rgb(h).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
}
/** a → b by t (0..1). */
export const mix = (a: string, b: string, t: number) => {
  const A = rgb(a);
  const B = rgb(b);
  return toHex(A.map((v, i) => v + (B[i]! - v) * t));
};
const isDark = (h: string) => luminance(h) < 0.18;
/** Black or white, whichever reads better on this colour (prefers a soft ink over pure black). */
export function readableOn(bg: string): string {
  const light = "#ffffff";
  const ink = "#1f1a24";
  return contrastRatio(light, bg) >= contrastRatio(ink, bg) ? light : ink;
}

/** The colours a business picks: the rest follow from these. */
export type BoothBaseColors = { background: string; text: string; primary: string; accent: string };

export function deriveColors(base: BoothBaseColors): BoothColors {
  const dark = isDark(base.background);
  // Derived colours are made readable on their own: only the main colours can break a rule.
  let surfaceT = dark ? 0.08 : 0.04;
  let surface = mix(base.background, base.text, surfaceT);
  while (contrastRatio(base.text, surface) < 4.5 && surfaceT > 0) {
    surfaceT = Math.max(0, surfaceT - 0.01);
    surface = mix(base.background, base.text, surfaceT);
  }
  let mutedT = 0.35;
  let textMuted = mix(base.text, base.background, mutedT);
  while (contrastRatio(textMuted, base.background) < 3 && mutedT > 0) {
    mutedT = Math.max(0, mutedT - 0.05);
    textMuted = mix(base.text, base.background, mutedT);
  }
  return {
    background: base.background,
    surface,
    text: base.text,
    textMuted,
    primary: base.primary,
    onPrimary: readableOn(base.primary),
    accent: base.accent,
    onAccent: readableOn(base.accent),
    border: mix(base.background, base.text, dark ? 0.22 : 0.14),
  };
}

type Problem = { message: string; blocking: boolean };

/**
 * Same rules as the desktop app's theme tests (contrast.test.ts). Blocking: guests could not read it.
 */
export function contrastProblems(c: BoothColors): Problem[] {
  const out: Problem[] = [];
  const need = (fg: string, bg: string, min: number, what: string, blocking = true) => {
    const r = contrastRatio(fg, bg);
    if (r < min) out.push({ message: `${what} is hard to read (contrast ${r.toFixed(1)}:1, needs ${min}:1).`, blocking });
  };
  need(c.text, c.background, 4.5, "Text on the background");
  need(c.text, c.surface, 4.5, "Text on cards");
  need(c.onPrimary, c.primary, 3, "Button text");
  need(c.textMuted, c.background, 3, "Small grey text");
  need(c.onAccent, c.accent, 3, "Text on the accent colour", false);
  return out;
}

/** Nudge colours until every rule passes, keeping the business's main colours. */
export function fixContrast(c: BoothColors): BoothColors {
  const out = { ...c };
  const towards = (bg: string) => (isDark(bg) ? "#ffffff" : "#000000");
  const push = (key: keyof BoothColors, bg: string, min: number) => {
    for (let t = 0.1; contrastRatio(out[key], bg) < min && t <= 1.01; t += 0.1) out[key] = mix(c[key], towards(bg), t);
  };
  push("text", out.background, 4.5);
  if (contrastRatio(out.text, out.surface) < 4.5) out.surface = mix(out.background, out.text, 0.02);
  push("text", out.surface, 4.5);
  out.onPrimary = readableOn(out.primary);
  if (contrastRatio(out.onPrimary, out.primary) < 3) out.primary = mix(out.primary, out.onPrimary === "#ffffff" ? "#000000" : "#ffffff", 0.35);
  out.onAccent = readableOn(out.accent);
  push("textMuted", out.background, 3);
  return out;
}

// ---------------------------------------------------------------------------
// Ready-made looks
// ---------------------------------------------------------------------------

export type BoothPreset = { id: string; label: string; base: BoothBaseColors; fonts: BoothThemeDoc["fonts"]; corners: BoothCorners };

export const BOOTH_PRESETS: BoothPreset[] = [
  { id: "classic", label: "Classic", base: { background: "#FFF8F0", text: "#1F1A24", primary: "#E4572E", accent: "#2E86AB" }, fonts: { display: "poppins", body: "inter" }, corners: "soft" },
  { id: "midnight", label: "Midnight gold", base: { background: "#0F0E13", text: "#F5F1E8", primary: "#D4AF37", accent: "#8C6FE6" }, fonts: { display: "playfair-display", body: "inter" }, corners: "soft" },
  { id: "blush", label: "Blush wedding", base: { background: "#FBEFF1", text: "#4A2A33", primary: "#B5536B", accent: "#C9A66B" }, fonts: { display: "playfair-display", body: "lora" }, corners: "round" },
  { id: "candy", label: "Candy party", base: { background: "#FFF4D6", text: "#2B2340", primary: "#FF4F79", accent: "#2EC4B6" }, fonts: { display: "fredoka", body: "nunito" }, corners: "round" },
  { id: "ocean", label: "Ocean", base: { background: "#EAF6FB", text: "#0F2A3D", primary: "#0E7CB4", accent: "#F4A259" }, fonts: { display: "montserrat", body: "dm-sans" }, corners: "soft" },
  { id: "forest", label: "Forest", base: { background: "#1D3B2F", text: "#F3EFE3", primary: "#E9C46A", accent: "#9CC5A1" }, fonts: { display: "rubik", body: "rubik" }, corners: "soft" },
  { id: "mono", label: "Black & white", base: { background: "#FFFFFF", text: "#111111", primary: "#111111", accent: "#9A9A9A" }, fonts: { display: "bebas-neue", body: "inter" }, corners: "square" },
  { id: "neon", label: "Neon night", base: { background: "#0D0221", text: "#F1F0FF", primary: "#05D9E8", accent: "#FF2A6D" }, fonts: { display: "baloo-2", body: "quicksand" }, corners: "round" },
  { id: "coffee", label: "Coffee shop", base: { background: "#8C373E", text: "#FFF7EE", primary: "#FFF7EE", accent: "#F4C98B" }, fonts: { display: "montserrat", body: "inter" }, corners: "soft" },
  { id: "sunset", label: "Sunset", base: { background: "#FFF1E6", text: "#3D1F2B", primary: "#E8505B", accent: "#F9A826" }, fonts: { display: "poppins", body: "dm-sans" }, corners: "round" },
  { id: "emerald", label: "Emerald luxe", base: { background: "#0E2F25", text: "#F4EEDC", primary: "#D9B26A", accent: "#7FB89E" }, fonts: { display: "playfair-display", body: "lora" }, corners: "soft" },
  { id: "pastel", label: "Baby pastel", base: { background: "#EAF4FB", text: "#29435C", primary: "#3F7FBF", accent: "#F7A9B8" }, fonts: { display: "quicksand", body: "nunito" }, corners: "round" },
  { id: "lunar", label: "Lunar red", base: { background: "#B3121B", text: "#FFF4E0", primary: "#F4C95D", accent: "#FF9F1C" }, fonts: { display: "playfair-display", body: "inter" }, corners: "soft" },
  { id: "merdeka", label: "Merah putih", base: { background: "#FFFFFF", text: "#1F1A24", primary: "#CE1126", accent: "#8A8A8A" }, fonts: { display: "montserrat", body: "inter" }, corners: "square" },
  { id: "gala", label: "Gala night", base: { background: "#0B1736", text: "#F3F6FF", primary: "#F5D06F", accent: "#6EA8FE" }, fonts: { display: "montserrat", body: "inter" }, corners: "soft" },
  { id: "spooky", label: "Spooky", base: { background: "#1B1325", text: "#F5EEFF", primary: "#F28C28", accent: "#9D6BFF" }, fonts: { display: "bebas-neue", body: "rubik" }, corners: "round" },
];

export function presetTheme(id: string, brandName?: string): BoothThemeDoc {
  const p = BOOTH_PRESETS.find((x) => x.id === id) ?? BOOTH_PRESETS[0]!;
  return {
    v: BOOTH_THEME_VERSION,
    preset: p.id,
    colors: fixContrast(deriveColors(p.base)),
    fonts: p.fonts,
    corners: p.corners,
    logo: null,
    logoWithName: true,
    background: null,
    copy: brandName ? { brandName: brandName.slice(0, BOOTH_COPY.brandName.max) } : {},
  };
}

/** Switch palette and fonts, keeping the business's logo, pictures and words. */
export function applyPreset(doc: BoothThemeDoc, id: string): BoothThemeDoc {
  const p = presetTheme(id);
  return { ...doc, preset: p.preset, colors: p.colors, fonts: p.fonts, corners: p.corners };
}

export const copyText = (doc: BoothThemeDoc, key: BoothCopyKey) => doc.copy[key]?.trim() || BOOTH_COPY[key].default;

// ---------------------------------------------------------------------------
// What the booth receives: GET /api/device/v1/theme
// ---------------------------------------------------------------------------

export const BOOTH_RADIUS: Record<BoothCorners, { sm: string; md: string; lg: string; pill: string }> = {
  square: { sm: "2px", md: "4px", lg: "6px", pill: "6px" },
  soft: { sm: "8px", md: "16px", lg: "28px", pill: "999px" },
  round: { sm: "14px", md: "26px", lg: "40px", pill: "999px" },
};

/** A file the booth downloads and keeps; the override names it as `cloud-theme:<name>`. */
export type BoothThemeFile = { name: string; url: string; bytes?: number };

export type BoothThemeResponse =
  | { theme: null }
  | {
      theme: {
        id: string;
        name: string;
        /** Changes whenever anything in the look changes (content hash). */
        version: string;
        /** Merged by the booth over its default theme (ThemeOverride). File paths are `cloud-theme:<name>`. */
        override: Record<string, unknown>;
        files: BoothThemeFile[];
      };
    };

/** Strength of the background colour laid over the start picture, so the words stay readable. */
export const BOOTH_PICTURE_FADE = 0.6;

export const CLOUD_THEME_PREFIX = "cloud-theme:";

/**
 * The desktop ThemeOverride for this look. `assetName(kind, assetId)` gives the file name the booth
 * stores a picture under (the server adds those files to the response).
 */
export function toBoothOverride(doc: BoothThemeDoc, name: string, assetName: (kind: "logo" | "background", assetId: string) => string): { override: Record<string, unknown>; fonts: string[] } {
  const c = doc.colors;
  const dark = isDark(c.background);
  const fontFiles = new Set<string>();
  const family = (id: BoothFontId, weights: number[]) => {
    const f = BOOTH_FONTS[id];
    const ws = [...new Set(weights.map((w) => nearestWeight(id, w)))].sort((a, b) => a - b);
    ws.forEach((w) => fontFiles.add(boothFontFile(id, w)));
    return { family: f.family, fallback: f.fallback, faces: ws.map((w) => ({ src: `${CLOUD_THEME_PREFIX}${boothFontFile(id, w)}`, weight: w })) };
  };
  const display = BOOTH_FONTS[doc.fonts.display];
  const button = nearestWeight(doc.fonts.display, 700);
  const override = {
    meta: { id: "cloud", name: name.slice(0, 60) },
    colors: {
      ...c,
      surfaceRaised: mix(c.surface, c.text, dark ? 0.06 : 0.0),
      overlay: dark ? "rgba(0, 0, 0, 0.6)" : "rgba(20, 16, 24, 0.55)",
    },
    fonts: {
      display: family(doc.fonts.display, [display.display, button]),
      body: family(doc.fonts.body, [400, 500, 600]),
      // Big numbers use the headline font.
      numbers: family(doc.fonts.display, [display.display]),
    },
    typography: {
      displayWeight: display.display,
      numbersWeight: display.display,
      bodyWeight: nearestWeight(doc.fonts.body, 400),
      buttonWeight: button,
      letterSpacingDisplay: display.kind === "display" ? "0.02em" : display.kind === "script" ? "0" : "-0.02em",
    },
    radius: BOOTH_RADIUS[doc.corners],
    shadow: dark
      ? { sm: "0 1px 3px rgba(0, 0, 0, 0.5)", md: "0 6px 18px rgba(0, 0, 0, 0.5)", lg: "0 18px 48px rgba(0, 0, 0, 0.6)" }
      : { sm: "0 1px 3px rgba(31, 26, 36, 0.10)", md: "0 6px 18px rgba(31, 26, 36, 0.12)", lg: "0 18px 48px rgba(31, 26, 36, 0.18)" },
    assets: {
      logo: doc.logo ? `${CLOUD_THEME_PREFIX}${assetName("logo", doc.logo.assetId)}` : "",
      logoWithName: doc.logo ? doc.logoWithName : true,
      attractBackground: doc.background ? `${CLOUD_THEME_PREFIX}${assetName("background", doc.background.assetId)}` : "",
      ...(doc.background ? { attractScrim: BOOTH_PICTURE_FADE } : {}),
    },
    copy: Object.fromEntries(COPY_KEYS.flatMap((k) => (doc.copy[k]?.trim() ? [[k, doc.copy[k]!.trim()]] : []))),
  };
  return { override, fonts: [...fontFiles] };
}
