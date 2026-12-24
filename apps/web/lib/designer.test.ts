import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { deflateSync } from "node:zlib";
import { blankDesign, parseDesignDoc, starterDesigns } from "@memori-abadi/contracts";
import { imageInfo } from "./image-info";
import { applyLayout, centreElement, changeFormat, duplicateElement, makeIcon, makeText, mirrorLeftToRight, moveElement } from "../features/designs/model";

function png(w: number, h: number) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type), data, Buffer.alloc(4)]);
  };
  return new Uint8Array(Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.alloc(h * (w * 4 + 1))))]));
}

describe("uploaded picture sniffing", () => {
  it("reads PNG, JPEG and WebP sizes from the bytes", () => {
    assert.deepEqual(imageInfo(png(640, 480)), { type: "image/png", width: 640, height: 480 });
    // Minimal JPEG: SOI, APP0 (len 16), SOF0 with 300×200.
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, ...new Array(14).fill(0), 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0xc8, 0x01, 0x2c, 0x03, ...new Array(12).fill(0)]);
    assert.deepEqual(imageInfo(jpg), { type: "image/jpeg", width: 300, height: 200 });
    const webp = new Uint8Array(30);
    webp.set(Buffer.from("RIFF"), 0);
    webp.set(Buffer.from("WEBPVP8X"), 8);
    webp.set([0x1f, 0x03, 0x00, 0x57, 0x02, 0x00], 24); // 800×600 (stored minus one)
    assert.deepEqual(imageInfo(webp), { type: "image/webp", width: 800, height: 600 });
  });
  it("refuses other files, whatever their name", () => {
    assert.equal(imageInfo(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")), null);
    assert.equal(imageInfo(new TextEncoder().encode("GIF89a........")), null);
    assert.equal(imageInfo(new Uint8Array([0xff, 0xd8, 0x00])), null);
  });
});

describe("designer edits", () => {
  it("a strip design becomes a postcard: decoration stretched, postcard boxes", () => {
    const strip = starterDesigns("strip").find((s) => s.id === "party")!.doc;
    const card = changeFormat(strip, "postcard", "card-4");
    assert.equal(card.format, "postcard");
    assert.equal(card.slots.length, 4);
    assert.equal(card.elements[0]!.x, strip.elements[0]!.x * 2);
    assert.equal(parseDesignDoc(card).ok, true);
  });
  it("a two-strip design becomes one strip: the right strip's decoration is dropped", () => {
    const pair = starterDesigns("strip-pair").find((s) => s.id === "party")!.doc;
    const strip = changeFormat(pair, "strip", "strip-3");
    assert.ok(strip.elements.every((e) => e.x < 600));
    assert.equal(strip.elements.length, pair.elements.length / 2);
  });
  it("copy left strip to right replaces the right strip", () => {
    let d = blankDesign("strip-pair");
    d = { ...d, elements: [makeIcon(d, "Heart"), { ...makeIcon(d, "Star"), x: 800 }] };
    const m = mirrorLeftToRight(d);
    assert.equal(m.elements.length, 2);
    assert.equal(m.elements[1]!.x, d.elements[0]!.x + 600);
    assert.equal(m.elements[1]!.type === "icon" && m.elements[1]!.icon, "Heart");
  });
  it("collage presets only apply to their print type", () => {
    const d = blankDesign("strip");
    assert.equal(applyLayout(d, "card-6"), d);
    assert.equal(applyLayout(d, "strip-4").slots.length, 4);
  });
  it("duplicate, reorder and centre", () => {
    let d = blankDesign("postcard");
    const t = makeText(d, "heading");
    d = { ...d, elements: [t, makeIcon(d, "Gift")] };
    const dup = duplicateElement(d, t.id);
    assert.equal(dup.doc.elements.length, 3);
    assert.notEqual(dup.id, t.id);
    assert.equal(dup.doc.elements[1]!.id, dup.id);
    const moved = moveElement(d, t.id, 1);
    assert.equal(moved.elements[1]!.id, t.id);
    const off = { ...d, elements: [{ ...t, x: 5 }] };
    assert.equal(centreElement(off, t.id, "x").elements[0]!.x, Math.round((1200 - t.width) / 2));
    assert.equal(parseDesignDoc(dup.doc).ok, true);
  });
});
