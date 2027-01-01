import { blobToDataUrl, embeddedFontCss } from "@/features/designs/fonts";

/** Photo size in a strip: a little wider than tall, like the boxes of a three-photo strip. */
const PHOTO = { width: 820, height: 752 };

/** Crop a camera picture or a file to the photo box, as a JPEG that only lives in this tab. */
export async function cropPhoto(source: CanvasImageSource, sw: number, sh: number, mirror: boolean): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = PHOTO.width;
  canvas.height = PHOTO.height;
  const ctx = canvas.getContext("2d");
  if (!ctx || !sw || !sh) throw new Error("No picture");
  const scale = Math.max(PHOTO.width / sw, PHOTO.height / sh);
  if (mirror) {
    ctx.translate(PHOTO.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, (PHOTO.width - sw * scale) / 2, (PHOTO.height - sh * scale) / 2, sw * scale, sh * scale);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
  if (!blob) throw new Error("No picture");
  return URL.createObjectURL(blob);
}

export async function photoFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    return await cropPhoto(bitmap, bitmap.width, bitmap.height, false);
  } finally {
    bitmap.close();
  }
}

/** Save the strip on screen as a print-size PNG. Everything it needs is put inside the picture first. */
export async function saveStrip(svg: SVGSVGElement, name: string): Promise<void> {
  const { width, height } = svg.viewBox.baseVal;
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.removeAttribute("class");
  await Promise.all(
    [...copy.querySelectorAll("image")].map(async (img) => {
      const href = img.getAttribute("href") ?? "";
      if (!href.startsWith("data:")) img.setAttribute("href", await blobToDataUrl(await (await fetch(href)).blob()));
    }),
  );
  const families = new Set([...copy.querySelectorAll("text")].map((t) => t.getAttribute("font-family") ?? ""));
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = await embeddedFontCss(families);
  copy.prepend(style);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No canvas");
    ctx.drawImage(img, 0, 0);
    // Safari can report an SVG as ready before the pictures inside it are; the second draw has them.
    await new Promise((r) => setTimeout(r, 120));
    ctx.drawImage(img, 0, 0);
    const png = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/png"));
    if (!png) throw new Error("No picture");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(png);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  } finally {
    URL.revokeObjectURL(url);
  }
}
