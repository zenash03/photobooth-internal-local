/** Pure helpers for changing a design document (kept out of the React component so they're testable). */
import {
  layoutById,
  sheetSize,
  slotArea,
  type DesignDoc,
  type DesignElement,
  type DesignFontKey,
  type DesignIconName,
  type DesignShapeKind,
  type FrameFormatName,
  NO_FILTERS,
} from "@memori-abadi/contracts";

export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const base = { rotation: 0, opacity: 1, behindPhotos: false, locked: false, hidden: false };

/** A box of this size centred on the sheet (or the left strip of a pair). */
function centred(doc: DesignDoc, width: number, height: number) {
  const area = doc.format === "strip-pair" ? slotArea(doc.format) : sheetSize(doc.format);
  return { x: Math.round((area.width - width) / 2), y: Math.round((area.height - height) / 2), width: Math.round(width), height: Math.round(height) };
}

const unit = (doc: DesignDoc) => (doc.format === "postcard" ? 1.6 : 1);

export function makeShape(doc: DesignDoc, shape: DesignShapeKind, cornerRadius = 0): DesignElement {
  const s = 220 * unit(doc);
  if (shape === "line") {
    return { ...base, ...centred(doc, s * 1.6, 8), id: newId("s"), type: "shape", shape, fill: null, stroke: "#1f1a24", strokeWidth: 6, cornerRadius: 0 };
  }
  return { ...base, ...centred(doc, s, s), id: newId("s"), type: "shape", shape, fill: "#e4572e", stroke: null, strokeWidth: 0, cornerRadius };
}

export function makeText(doc: DesignDoc, kind: "heading" | "subheading" | "body"): DesignElement {
  const u = unit(doc);
  const preset = {
    heading: { text: "Add a heading", fontSize: 64 * u, font: "poppins" as DesignFontKey, bold: true },
    subheading: { text: "Add a subheading", fontSize: 40 * u, font: "poppins" as DesignFontKey, bold: false },
    body: { text: "Add a little text", fontSize: 26 * u, font: "poppins" as DesignFontKey, bold: false },
  }[kind];
  const width = (doc.format === "postcard" ? 1000 : 520) as number;
  return {
    ...base,
    ...centred(doc, width, preset.fontSize * 1.2),
    id: newId("t"),
    type: "text",
    text: preset.text,
    font: preset.font,
    fontSize: Math.round(preset.fontSize),
    bold: preset.bold,
    italic: false,
    fill: "#1f1a24",
    align: "center",
    letterSpacing: 0,
    stroke: null,
    strokeWidth: 0,
  };
}

export function makeIcon(doc: DesignDoc, icon: DesignIconName): DesignElement {
  const s = 140 * unit(doc);
  return { ...base, ...centred(doc, s, s), id: newId("i"), type: "icon", icon, color: "#1f1a24", lineWidth: 2 };
}

/** A picture scaled to fit about 60% of the width, keeping its shape. */
export function makeImage(doc: DesignDoc, asset: { id: string; width: number; height: number }): DesignElement {
  const area = doc.format === "strip-pair" ? slotArea(doc.format) : sheetSize(doc.format);
  const k = Math.min((area.width * 0.6) / asset.width, (area.height * 0.6) / asset.height);
  return { ...base, ...centred(doc, asset.width * k, asset.height * k), id: newId("p"), type: "image", assetId: asset.id, filters: NO_FILTERS };
}

export const updateElement = (doc: DesignDoc, id: string, patch: Partial<DesignElement>): DesignDoc => ({
  ...doc,
  elements: doc.elements.map((e) => (e.id === id ? ({ ...e, ...patch } as DesignElement) : e)),
});

export const removeElement = (doc: DesignDoc, id: string): DesignDoc => ({ ...doc, elements: doc.elements.filter((e) => e.id !== id) });

export function duplicateElement(doc: DesignDoc, id: string): { doc: DesignDoc; id: string | null } {
  const i = doc.elements.findIndex((e) => e.id === id);
  const src = doc.elements[i];
  if (!src) return { doc, id: null };
  const copy = { ...src, id: newId(src.type[0]!), x: src.x + 30, y: src.y + 30, locked: false } as DesignElement;
  const elements = [...doc.elements];
  elements.splice(i + 1, 0, copy);
  return { doc: { ...doc, elements }, id: copy.id };
}

/** Move one step up (towards the front) or down within the elements list. */
export function moveElement(doc: DesignDoc, id: string, dir: 1 | -1): DesignDoc {
  const i = doc.elements.findIndex((e) => e.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= doc.elements.length) return doc;
  const elements = [...doc.elements];
  [elements[i], elements[j]] = [elements[j]!, elements[i]!];
  return { ...doc, elements };
}

/** Centre an element on the sheet (or on its strip of a pair) horizontally or vertically. */
export function centreElement(doc: DesignDoc, id: string, axis: "x" | "y"): DesignDoc {
  const el = doc.elements.find((e) => e.id === id);
  if (!el) return doc;
  const sheet = sheetSize(doc.format);
  if (axis === "y") return updateElement(doc, id, { y: Math.round((sheet.height - el.height) / 2) });
  const strip = doc.format === "strip-pair" ? slotArea(doc.format).width : sheet.width;
  const offset = doc.format === "strip-pair" && el.x + el.width / 2 >= strip ? strip : 0;
  return updateElement(doc, id, { x: Math.round(offset + (strip - el.width) / 2) });
}

/** Use a collage preset: new photo boxes, decoration kept. */
export function applyLayout(doc: DesignDoc, layoutId: string): DesignDoc {
  const layout = layoutById(layoutId);
  if (!layout || !layout.formats.includes(doc.format)) return doc;
  return { ...doc, layoutId, slots: layout.slots };
}

/**
 * Change the print type. Decoration keeps its place; going between a single strip and a postcard
 * stretches it sideways so it stays on the sheet.
 */
export function changeFormat(doc: DesignDoc, format: FrameFormatName, layoutId: string): DesignDoc {
  if (format === doc.format) return doc;
  const from = sheetSize(doc.format).width;
  const to = sheetSize(format).width;
  // Only a single strip ↔ postcard changes the drawing's shape; a pair's left strip is a single strip.
  const stretch = (doc.format === "strip" && format === "postcard") || (doc.format === "postcard" && format === "strip");
  const k = stretch ? to / from : 1;
  const elements = doc.elements
    .map((e) => (k === 1 ? e : ({ ...e, x: Math.round(e.x * k) } as DesignElement)))
    .filter((e) => !(format === "strip" && e.x >= to));
  const layout = layoutById(layoutId)!;
  return { ...doc, format, layoutId: layout.id, slots: layout.slots, elements };
}

/** Two strips: replace the right strip's decoration with a copy of the left strip's. */
export function mirrorLeftToRight(doc: DesignDoc): DesignDoc {
  if (doc.format !== "strip-pair") return doc;
  const w = slotArea(doc.format).width;
  const left = doc.elements.filter((e) => e.x + e.width / 2 < w);
  const copies = left.map((e) => ({ ...e, id: newId(e.type[0]!), x: e.x + w }) as DesignElement);
  return { ...doc, elements: [...left, ...copies] };
}

export function elementLabel(e: DesignElement): string {
  switch (e.type) {
    case "text":
      return e.text.trim().split("\n")[0]!.slice(0, 28) || "Text";
    case "icon":
      return e.icon.replace(/([a-z])([A-Z0-9])/g, "$1 $2");
    case "image":
      return "Picture";
    case "shape":
      return { rect: "Rectangle", ellipse: "Circle", triangle: "Triangle", star: "Star", heart: "Heart", line: "Line" }[e.shape];
  }
}
