import type { GalleryPhotoView } from "@/lib/server/gallery/service";

const SLIDE_MS = 2200;
const FADE_MS = 450;
const WIDTH = 1080;
const HEIGHT = 1350;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image load failed"));
    img.src = src;
  });
}

function pickMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video recording is not supported in this browser");
  }
  const candidates = [
    { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm;codecs=vp8", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mime)) return c;
  }
  throw new Error("No supported video format in this browser");
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  alpha: number,
): void {
  const scale = Math.max(WIDTH / img.naturalWidth, HEIGHT / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  const x = (WIDTH - w) / 2;
  const y = (HEIGHT - h) / 2;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

/**
 * Build a short vertical slideshow video from gallery photos (client-side).
 * Uses same-origin mediaPath so canvas is not tainted. Prefers MP4 when the
 * browser supports it; falls back to WebM.
 */
export async function renderGalleryVideo(
  photos: GalleryPhotoView[],
  onProgress?: (ratio: number) => void,
): Promise<{ blob: Blob; filename: string }> {
  if (photos.length === 0) throw new Error("No photos to include");

  const { mime, ext } = pickMime();
  const images = await Promise.all(photos.map((p) => loadImage(p.mediaPath || p.viewUrl)));

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  const stream = canvas.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const blobType = mime.split(";")[0] || "video/webm";
  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onerror = () => reject(new Error("Recording failed"));
    recorder.onstop = () => resolve(new Blob(chunks, { type: blobType }));
  });

  recorder.start(200);

  const total = images.length * SLIDE_MS;
  const started = performance.now();

  for (let i = 0; i < images.length; i++) {
    const current = images[i]!;
    const previous = images[i - 1] ?? null;
    const slideStart = performance.now();

    while (performance.now() - slideStart < SLIDE_MS) {
      const elapsed = performance.now() - slideStart;
      const fade = previous ? Math.min(1, elapsed / FADE_MS) : 1;
      ctx.fillStyle = "#1f1a24";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      if (previous && fade < 1) drawCover(ctx, previous, 1 - fade);
      drawCover(ctx, current, fade);
      // Soft brand footer bar
      ctx.fillStyle = "rgba(31, 26, 36, 0.45)";
      ctx.fillRect(0, HEIGHT - 72, WIDTH, 72);
      ctx.fillStyle = "#fff8f0";
      ctx.font = "600 28px system-ui, sans-serif";
      ctx.fillText("MemoriAbadi", 40, HEIGHT - 30);
      onProgress?.(Math.min(0.99, (performance.now() - started) / total));
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));
    }
  }

  recorder.stop();
  stream.getTracks().forEach((t) => t.stop());
  const blob = await done;
  onProgress?.(1);
  return { blob, filename: `memori-abadi-memories.${ext}` };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
