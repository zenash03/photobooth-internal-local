import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { describe, it } from "node:test";
import {
  buildFrameSvg,
  categoryCounts,
  checkSlots,
  frameLayout,
  formatsForImage,
  frameTemplateJson,
  MAX_FRAME_CATEGORIES,
  MAX_FRAME_CATEGORY_LENGTH,
  normalizeFrameCategories,
  previewSize,
  readPngInfo,
  sortSlotsReadingOrder,
} from "@memori-abadi/contracts";

/** Minimal valid PNG header + IDAT for the given size and colour type. */
function png(width: number, height: number, colorType: number, extraChunk?: string): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, "ascii"), data, Buffer.alloc(4)]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk("IHDR", ihdr),
      ...(extraChunk ? [chunk(extraChunk, Buffer.from([0, 0, 0]))] : []),
      chunk("IDAT", deflateSync(Buffer.alloc(8))),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

describe("readPngInfo", () => {
  it("reads size and alpha", () => {
    assert.deepEqual(readPngInfo(png(600, 1800, 6)), { width: 600, height: 1800, hasAlpha: true });
    assert.deepEqual(readPngInfo(png(1200, 1800, 2)), { width: 1200, height: 1800, hasAlpha: false });
  });
  it("counts a tRNS chunk as transparency", () => {
    assert.equal(readPngInfo(png(600, 1800, 3, "tRNS"))?.hasAlpha, true);
  });
  it("rejects non-PNG data", () => {
    assert.equal(readPngInfo(new TextEncoder().encode("<svg>not a png at all, definitely not</svg>")), null);
  });
});

describe("checkSlots", () => {
  const ok = { x: 40, y: 40, width: 520, height: 400 };
  it("accepts slots inside the frame", () => {
    assert.deepEqual(checkSlots("strip", [ok]).problems, []);
  });
  it("needs at least one and at most eight slots", () => {
    assert.equal(checkSlots("strip", []).problems.length, 1);
    assert.match(checkSlots("strip", Array(9).fill(ok)).problems.join(), /At most 8/);
  });
  it("rejects slots outside, too small or fractional", () => {
    assert.match(checkSlots("strip", [{ x: 100, y: 40, width: 520, height: 400 }]).problems.join(), /outside/);
    assert.match(checkSlots("strip", [{ x: 40, y: 40, width: 20, height: 400 }]).problems.join(), /too small/);
    assert.match(checkSlots("strip", [{ x: 40.5, y: 40, width: 100, height: 100 }]).problems.join(), /whole pixels/);
  });
  it("a postcard is wider", () => {
    assert.deepEqual(checkSlots("postcard", [{ x: 640, y: 40, width: 520, height: 400 }]).problems, []);
  });
  it("warns about edges and overlaps", () => {
    const w = checkSlots("strip", [{ x: 10, y: 40, width: 300, height: 300 }, { x: 200, y: 200, width: 300, height: 300 }]).warnings;
    assert.match(w.join(), /may be cut/);
    assert.match(w.join(), /Photos 1 and 2 overlap/);
  });
});

describe("sortSlotsReadingOrder", () => {
  it("top to bottom, then left to right", () => {
    const s = sortSlotsReadingOrder([
      { x: 620, y: 900, width: 500, height: 400 },
      { x: 40, y: 905, width: 500, height: 400 },
      { x: 40, y: 40, width: 500, height: 400 },
    ]);
    assert.deepEqual(s.map((x) => [x.x, x.y]), [[40, 40], [40, 905], [620, 900]]);
  });
});

describe("buildFrameSvg", () => {
  const slots = [
    { x: 40, y: 40, width: 520, height: 400 },
    { x: 40, y: 480, width: 520, height: 400 },
  ];
  const svg = buildFrameSvg("strip", slots, "iVBORw0KGgo=");
  it("uses the desktop viewBox and numbered photo rects", () => {
    assert.match(svg, /viewBox="0 0 600 1800"/);
    assert.match(svg, /<rect id="photo-1" x="40" y="40" width="520" height="400"/);
    assert.match(svg, /<rect id="photo-2" x="40" y="480"/);
  });
  it("draws the PNG after the photos, so it sits on top", () => {
    assert.ok(svg.indexOf('id="photo-2"') < svg.indexOf("<image"));
    assert.match(svg, /href="data:image\/png;base64,iVBORw0KGgo="/);
  });
  it("has nothing the desktop rejects", () => {
    assert.doesNotMatch(svg, /<script|foreignObject|\son[a-z]+=|@import|url\(/i);
    for (const href of svg.matchAll(/href="([^"]*)"/g)) assert.match(href[1]!, /^data:image\//);
  });
  it("refuses a non-base64 overlay", () => {
    assert.throws(() => buildFrameSvg("strip", slots, '"/><script>'));
  });
});

describe("template.json", () => {
  it("matches the built-in templates' layout ids", () => {
    assert.deepEqual(frameLayout("strip", 3), { layout: "3-row", layoutName: "Strip · 3 photos" });
    assert.deepEqual(frameTemplateJson({ templateId: "cloud-x", name: "A", format: "postcard", shots: 4 }), {
      id: "cloud-x",
      name: "A",
      shots: 4,
      format: "postcard",
      layout: "postcard-4",
      layoutName: "Postcard · 4 photos",
      preview: "preview.png",
    });
  });
});

describe("frame categories", () => {
  it("trims, collapses spaces and drops duplicates case-insensitively (first spelling wins)", () => {
    assert.deepEqual(normalizeFrameCategories(["  Christmas ", "christmas", "New   Year", "", "   ", 5, null, "Wedding"]), [
      "Christmas",
      "New Year",
      "Wedding",
    ]);
  });

  it("limits the number and length of categories and strips control characters", () => {
    const many = Array.from({ length: 10 }, (_, i) => `Cat ${i}`);
    assert.equal(normalizeFrameCategories(many).length, MAX_FRAME_CATEGORIES);
    const [long] = normalizeFrameCategories(["x".repeat(80)]);
    assert.equal(long?.length, MAX_FRAME_CATEGORY_LENGTH);
    assert.deepEqual(normalizeFrameCategories(["Bad\u0000\nName"]), ["BadName"]);
  });

  it("ignores anything that is not a list", () => {
    assert.deepEqual(normalizeFrameCategories("Christmas"), []);
    assert.deepEqual(normalizeFrameCategories({ a: 1 }), []);
  });

  it("counts frames per category, A to Z, merging spellings", () => {
    assert.deepEqual(categoryCounts([{ categories: ["Wedding", "Floral"] }, { categories: ["wedding"] }, { categories: [] }]), [
      { name: "Floral", count: 1 },
      { name: "Wedding", count: 2 },
    ]);
  });

  it("puts categories in template.json only when there are some", () => {
    assert.deepEqual(frameTemplateJson({ templateId: "cloud-x", name: "A", format: "strip", shots: 3, categories: ["Christmas"] }).categories, ["Christmas"]);
    assert.equal("categories" in frameTemplateJson({ templateId: "cloud-x", name: "A", format: "strip", shots: 3, categories: [] }), false);
  });
});

describe("print types (cut / no cut)", () => {
  it("accepts any resolution with the right shape", () => {
    assert.deepEqual(formatsForImage(600, 1800), ["strip"]);
    assert.deepEqual(formatsForImage(2400, 7200), ["strip"]);
    assert.deepEqual(formatsForImage(1200, 1800), ["postcard", "strip-pair"]);
    // The upload that failed: a 4×6 at ~920 dpi.
    assert.deepEqual(formatsForImage(3691, 5536), ["postcard", "strip-pair"]);
    assert.deepEqual(formatsForImage(1000, 1000), []);
    assert.deepEqual(formatsForImage(1200, 1700), []);
    assert.deepEqual(formatsForImage(0, 0), []);
  });

  it("keeps the photo boxes of a two-strip sheet on its left strip", () => {
    const ok = checkSlots("strip-pair", [{ x: 40, y: 60, width: 520, height: 400 }]);
    assert.deepEqual(ok.problems, []);
    const off = checkSlots("strip-pair", [{ x: 640, y: 60, width: 520, height: 400 }]);
    assert.match(off.problems.join(" "), /left strip/);
    // The same box is fine on a postcard (the whole sheet).
    assert.deepEqual(checkSlots("postcard", [{ x: 640, y: 60, width: 520, height: 400 }]).problems, []);
  });

  it("builds a left and a right strip from one 4×6 picture", () => {
    const slots = [{ x: 40, y: 60, width: 520, height: 400 }];
    const left = buildFrameSvg("strip-pair", slots, "QUJD");
    const right = buildFrameSvg("strip-pair", slots, "QUJD", "right");
    for (const svg of [left, right]) {
      assert.match(svg, /viewBox="0 0 600 1800"/);
      assert.match(svg, /<rect id="photo-1" x="40" y="60"/);
      assert.match(svg, /width="1200" height="1800" preserveAspectRatio/);
    }
    assert.match(left, /<image x="0"/);
    assert.match(right, /<image x="-600"/);
    assert.throws(() => buildFrameSvg("postcard", slots, "QUJD", "right"));
  });

  it("previews a two-strip sheet as its left strip and lays it out as a strip", () => {
    assert.deepEqual(previewSize("strip-pair"), { width: 400, height: 1200 });
    assert.deepEqual(previewSize("postcard"), { width: 800, height: 1200 });
    assert.equal(frameLayout("strip-pair", 3).layout, "3-row");
  });
});
