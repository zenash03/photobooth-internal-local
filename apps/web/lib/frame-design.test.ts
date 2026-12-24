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
} from "@snap2snap/contracts";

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
