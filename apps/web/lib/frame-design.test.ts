import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  blankDesign,
  checkSlots,
  COLLAGE_LAYOUTS,
  designAssetIds,
  FRAME_FORMATS,
  layoutsFor,
  parseDesignDoc,
  sheetSlots,
  starterDesigns,
  builtInTemplates,
  designColors,
  swapColor,
  templateTexts,
  TEMPLATE_CATEGORIES,
  withFreshIds,
} from "@memori-abadi/contracts";

describe("collage layouts", () => {
  it("every preset passes the photo box rules with no warnings, for each print type it offers", () => {
    for (const layout of COLLAGE_LAYOUTS) {
      for (const format of layout.formats) {
        const { problems, warnings } = checkSlots(format, layout.slots);
        assert.deepEqual(problems, [], `${layout.id} on ${format}`);
        assert.deepEqual(warnings, [], `${layout.id} on ${format}`);
        assert.equal(layout.slots.length, layout.photos, layout.id);
      }
    }
  });
  it("each print type has a choice of photo counts", () => {
    assert.deepEqual(layoutsFor("strip").map((l) => l.photos), [2, 3, 4]);
    assert.deepEqual(layoutsFor("strip-pair").map((l) => l.photos), [2, 3, 4]);
    assert.deepEqual(layoutsFor("postcard").map((l) => l.photos), [1, 2, 3, 4, 6]);
  });
  it("a two-strip sheet repeats the boxes on the right strip", () => {
    const slots = layoutsFor("strip-pair")[0]!.slots;
    const all = sheetSlots("strip-pair", slots);
    assert.equal(all.length, slots.length * 2);
    assert.deepEqual(all[slots.length], { ...slots[0]!, x: slots[0]!.x + 600 });
    assert.deepEqual(sheetSlots("postcard", slots), slots);
  });
});

describe("design documents", () => {
  it("starter designs and blank designs are valid for every print type", () => {
    for (const format of FRAME_FORMATS) {
      assert.equal(parseDesignDoc(blankDesign(format)).ok, true, format);
      for (const s of starterDesigns(format)) {
        const r = parseDesignDoc(s.doc);
        assert.equal(r.ok, true, `${format}/${s.id}: ${r.ok ? "" : r.error}`);
      }
    }
  });
  it("two-strip starters copy their decoration onto the right strip", () => {
    const party = starterDesigns("strip-pair").find((s) => s.id === "party")!;
    const left = party.doc.elements.filter((e) => e.x < 600).length;
    const right = party.doc.elements.filter((e) => e.x >= 600).length;
    assert.ok(left > 0);
    assert.equal(left, right);
  });
  it("refuses broken documents with a readable reason", () => {
    const doc = blankDesign("postcard");
    assert.equal(parseDesignDoc({ ...doc, v: 2 }).ok, false);
    const bad = parseDesignDoc({ ...doc, background: { color: "red", image: null } });
    assert.equal(bad.ok, false);
    assert.match(bad.ok ? "" : bad.error, /background\.color/);
    const off = parseDesignDoc({ ...doc, slots: [{ x: 900, y: 60, width: 600, height: 400 }] });
    assert.equal(off.ok, false);
    const dupe = { id: "a1", type: "icon", icon: "Heart", color: "#ff0000", x: 0, y: 0, width: 50, height: 50 };
    assert.equal(parseDesignDoc({ ...doc, elements: [dupe, dupe] }).ok, false);
    assert.equal(parseDesignDoc({ ...doc, elements: [{ ...dupe, icon: "NotAnIcon" }] }).ok, false);
  });
  it("fills defaults and lists the pictures it uses", () => {
    const asset = "0b8f7c2e-1111-4222-8333-944455556666";
    const r = parseDesignDoc({
      ...blankDesign("strip"),
      background: { color: "#ffffff", image: { assetId: asset } },
      elements: [{ id: "p1", type: "image", assetId: asset, x: 0, y: 0, width: 100, height: 100 }],
    });
    assert.ok(r.ok);
    const img = r.doc.elements[0]!;
    assert.equal(img.type, "image");
    assert.deepEqual(img.type === "image" ? img.filters : null, { brightness: 0, contrast: 0, saturation: 0, blur: 0, grayscale: false });
    assert.equal(img.behindPhotos, false);
    assert.deepEqual(designAssetIds(r.doc), [asset]);
  });
});

describe("template library", () => {
  it("every template is valid for every print type and every collage, and keeps the photo boxes", () => {
    for (const format of FRAME_FORMATS) {
      for (const layout of layoutsFor(format)) {
        for (const t of builtInTemplates(format, layout.id)) {
          const r = parseDesignDoc(t.doc);
          assert.equal(r.ok, true, `${format}/${layout.id}/${t.id}: ${r.ok ? "" : r.error}`);
          assert.deepEqual(t.doc.slots, layout.slots, `${t.id} keeps the collage`);
          assert.ok(t.doc.elements.length <= 150, `${t.id} element count`);
        }
      }
    }
  });
  it("covers every category, with text that fits under the photos", () => {
    const all = builtInTemplates("strip", "strip-4");
    for (const c of TEMPLATE_CATEGORIES) assert.ok(all.some((t) => t.category === c.id), c.id);
    assert.ok(all.length >= 18);
    const bottom = Math.max(...all[0]!.doc.slots.map((s) => s.y + s.height));
    for (const t of all) {
      for (const e of t.doc.elements.filter((x) => x.type === "text")) {
        assert.ok(e.y >= bottom && e.y + e.height <= 1800, `${t.id}: text stays in the space under the photos`);
        assert.ok(e.x >= 0 && e.x + e.width <= 600, `${t.id}: text stays on the strip`);
      }
    }
  });
  it("a custom collage (boxes moved by hand) is kept too", () => {
    const slots = [{ x: 60, y: 80, width: 480, height: 600 }];
    const t = builtInTemplates("strip", "custom", slots).find((x) => x.id === "party")!;
    assert.deepEqual(t.doc.slots, slots);
    assert.equal(t.doc.layoutId, "custom");
  });
  it("quick edit lists the words once, also on a two-strip sheet; fresh ids keep the right-strip link", () => {
    const t = builtInTemplates("strip-pair").find((x) => x.id === "wedding")!;
    const texts = templateTexts(t.doc);
    assert.deepEqual(texts.map((x) => x.text), ["Rina & Budi", "24 DESEMBER 2026"]);
    const fresh = withFreshIds(t.doc);
    const ids = new Set(fresh.elements.map((e) => e.id));
    for (const e of fresh.elements) if (e.id.endsWith("_R")) assert.ok(ids.has(e.id.slice(0, -2)), "mirror has its left element");
    assert.equal(fresh.elements.filter((e) => e.id.endsWith("_R")).length, t.doc.elements.length / 2);
  });
  it("swapping a colour changes it everywhere", () => {
    const t = builtInTemplates("postcard").find((x) => x.id === "christmas")!;
    const colors = designColors(t.doc);
    assert.equal(colors[0], "#1d4d3a", "background first");
    const swapped = swapColor(t.doc, "#E9C46A", "#ff0000");
    assert.ok(!designColors(swapped).includes("#e9c46a"));
    assert.ok(designColors(swapped).includes("#ff0000"));
    assert.equal(swapColor(t.doc, "#1d4d3a", "#000000").background.color, "#000000");
  });
});

describe("template decoration", () => {
  it("scattered pieces never sit on the title words", () => {
    for (const format of FRAME_FORMATS) {
      for (const t of builtInTemplates(format)) {
        const texts = t.doc.elements.filter((e) => e.type === "text");
        const pieces = t.doc.elements.filter((e) => e.behindPhotos && (e.type === "icon" || (e.type === "shape" && e.shape !== "rect")));
        for (const p of pieces)
          for (const x of texts) {
            const overlapW = Math.min(p.x + p.width, x.x + x.width * 0.92) - Math.max(p.x, x.x + x.width * 0.08);
            const overlapH = Math.min(p.y + p.height, x.y + x.height) - Math.max(p.y, x.y);
            assert.ok(!(overlapW > 0 && overlapH > 0), `${format}/${t.id}: piece at ${p.x},${p.y} covers "${x.type === "text" ? x.text : ""}"`);
          }
      }
    }
  });
});
