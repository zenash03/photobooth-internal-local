/**
 * Type and size of an uploaded picture from its first bytes (never trust the file name or the
 * browser's type). PNG, JPEG and WebP only.
 */
export type ImageInfo = { type: "image/png" | "image/jpeg" | "image/webp"; width: number; height: number };

export function imageInfo(b: Uint8Array): ImageInfo | null {
  const u32be = (o: number) => ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0;
  const u16be = (o: number) => (b[o]! << 8) | b[o + 1]!;
  const u16le = (o: number) => b[o]! | (b[o + 1]! << 8);
  const u24le = (o: number) => b[o]! | (b[o + 1]! << 8) | (b[o + 2]! << 16);
  const ascii = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  const ok = (type: ImageInfo["type"], width: number, height: number): ImageInfo | null =>
    width > 0 && height > 0 && width <= 20000 && height <= 20000 ? { type, width, height } : null;

  // PNG: signature, then IHDR first.
  if (b.length >= 24 && b[0] === 0x89 && ascii(1, 3) === "PNG" && ascii(12, 4) === "IHDR") return ok("image/png", u32be(16), u32be(20));

  // JPEG: walk the markers to the first SOF.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let o = 2;
    while (o + 9 < b.length) {
      if (b[o] !== 0xff) return null;
      const marker = b[o + 1]!;
      if (marker === 0xff) {
        o += 1;
        continue;
      }
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        o += 2;
        continue;
      }
      const len = u16be(o + 2);
      if (len < 2) return null;
      const sof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (sof) return ok("image/jpeg", u16be(o + 7), u16be(o + 5));
      o += 2 + len;
    }
    return null;
  }

  // WebP: RIFF....WEBP, then VP8 / VP8L / VP8X.
  if (b.length >= 30 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    const chunk = ascii(12, 4);
    if (chunk === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return ok("image/webp", u16le(26) & 0x3fff, u16le(28) & 0x3fff);
    if (chunk === "VP8L" && b[20] === 0x2f) {
      const bits = (b[21]! | (b[22]! << 8) | (b[23]! << 16) | (b[24]! << 24)) >>> 0;
      return ok("image/webp", (bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1);
    }
    if (chunk === "VP8X") return ok("image/webp", u24le(24) + 1, u24le(27) + 1);
  }
  return null;
}
