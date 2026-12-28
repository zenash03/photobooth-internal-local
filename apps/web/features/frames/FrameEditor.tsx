"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import {
  checkSlots,
  FRAME_FORMATS,
  FRAME_SIZES,
  formatsForImage,
  MAX_FRAME_NAME_LENGTH,
  MAX_FRAME_PNG_BYTES,
  MAX_FRAME_SLOTS,
  MIN_SLOT_SIZE,
  previewSize,
  slotArea,
  sortSlotsReadingOrder,
  STRIP_SIZE,
  type FrameFormatName,
  type FrameSlot,
  type ScheduleInput,
} from "@memori-abadi/contracts";
import { Button, buttonClass, Card, CardTitle, cx, Field, FormError, inputClass } from "@/components/ui";
import type { SaveFrameResult } from "./actions";
import { CategoryInput } from "./CategoryInput";

type Target =
  | { kind: "photoboxes"; options: Array<{ id: string; name: string }>; selected: string[] }
  | { kind: "audience"; options: Array<{ id: string; name: string }>; audience: "ALL" | "SELECTED"; selected: string[] };

type Props = {
  save: (formData: FormData) => Promise<SaveFrameResult>;
  cancelHref: string;
  target: Target;
  /** Categories already used by frames this person can see, for suggestions. */
  categorySuggestions: string[];
  initial?: { name: string; format: FrameFormatName; slots: FrameSlot[]; categories: string[]; overlayUrl: string; schedule?: ScheduleInput };
  /** Made in the frame designer: load its rendered PNG and photo boxes instead of an upload. */
  fromDesign?: { id: string; url: string; name: string; format: FrameFormatName; slots: FrameSlot[] };
};

/** Height of the editing stage on screen; print pixels are scaled to fit. */
const STAGE_HEIGHT = 640;
/** The transparency map samples one pixel per CELL×CELL block. */
const CELL = 4;
/** Marker colours for the photo boxes on screen only (never printed): inks that read on any frame. */
const SLOT_COLORS = ["#C4361F", "#1F5F8B", "#C98A1B", "#2F6B45", "#6B4C9A", "#9B2814", "#2E7F86", "#7A5A2E"];

type Drag = { index: number; mode: "move" | "nw" | "ne" | "sw" | "se"; startX: number; startY: number; start: FrameSlot };

/** Opaque/transparent map of the PNG, one cell per CELL px. */
type AlphaMap = { cols: number; rows: number; transparent: Uint8Array };

function readAlpha(img: HTMLImageElement): AlphaMap {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cols = Math.floor(canvas.width / CELL);
  const rows = Math.floor(canvas.height / CELL);
  const transparent = new Uint8Array(cols * rows);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * CELL + CELL / 2;
      const y = r * CELL + CELL / 2;
      transparent[r * cols + c] = data[(y * canvas.width + x) * 4 + 3]! < 128 ? 1 : 0;
    }
  }
  canvas.width = canvas.height = 0;
  return { cols, rows, transparent };
}

/** Rectangular-ish transparent holes, as photo boxes (largest first, max 8, then reading order). */
function detectHoles(map: AlphaMap, format: FrameFormatName): FrameSlot[] {
  // Holes are looked for in the photo area: the left strip of a two-strip sheet (its right strip repeats them).
  const { width: W, height: H } = slotArea(format);
  const seen = new Uint8Array(map.transparent.length);
  const found: Array<FrameSlot & { area: number }> = [];
  const queue = new Int32Array(map.transparent.length);
  for (let start = 0; start < map.transparent.length; start++) {
    if (!map.transparent[start] || seen[start]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    seen[start] = 1;
    let minC = Infinity, minR = Infinity, maxC = -1, maxR = -1, count = 0;
    while (head < tail) {
      const i = queue[head++]!;
      const c = i % map.cols;
      const r = (i - c) / map.cols;
      count++;
      minC = Math.min(minC, c); maxC = Math.max(maxC, c); minR = Math.min(minR, r); maxR = Math.max(maxR, r);
      const next = [c > 0 ? i - 1 : -1, c < map.cols - 1 ? i + 1 : -1, r > 0 ? i - map.cols : -1, r < map.rows - 1 ? i + map.cols : -1];
      for (const n of next) {
        if (n >= 0 && map.transparent[n] && !seen[n]) {
          seen[n] = 1;
          queue[tail++] = n;
        }
      }
    }
    const boxCells = (maxC - minC + 1) * (maxR - minR + 1);
    const width = (maxC - minC + 1) * CELL;
    const height = (maxR - minR + 1) * CELL;
    // Skip the background around a frame (huge), specks or odd shapes (photos are boxes), and holes outside the photo area.
    if (width * height > W * H * 0.85 || width < MIN_SLOT_SIZE || height < MIN_SLOT_SIZE || count / boxCells < 0.55) continue;
    if ((maxC + 1) * CELL > W + CELL) continue;
    // Grow by one cell so the photo runs under the frame's edge instead of leaving a white line.
    const x = Math.max(0, minC * CELL - CELL);
    const y = Math.max(0, minR * CELL - CELL);
    found.push({
      x,
      y,
      width: Math.min(W, (maxC + 1) * CELL + CELL) - x,
      height: Math.min(H, (maxR + 1) * CELL + CELL) - y,
      area: count,
    });
  }
  const biggest = found.sort((a, b) => b.area - a.area).slice(0, MAX_FRAME_SLOTS);
  return sortSlotsReadingOrder(biggest.map(({ x, y, width, height }) => ({ x, y, width, height })));
}

/** Share of the slot covered by opaque picture (0–1). */
function coverage(map: AlphaMap, s: FrameSlot): number {
  let opaque = 0, total = 0;
  for (let r = Math.floor(s.y / CELL); r < Math.min(map.rows, Math.ceil((s.y + s.height) / CELL)); r++) {
    for (let c = Math.floor(s.x / CELL); c < Math.min(map.cols, Math.ceil((s.x + s.width) / CELL)); c++) {
      total++;
      if (!map.transparent[r * map.cols + c]) opaque++;
    }
  }
  return total ? opaque / total : 0;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not read the picture."));
    img.src = src;
  });
}

/** Largest original we try to decode in the browser (a 4×6 at 1200 dpi is ~35 MB as PNG). */
const MAX_SOURCE_BYTES = 60 * 1024 * 1024;

/**
 * Scale a picture to the exact print size, keeping transparency. Big downscales go in halving steps,
 * which keeps thin lines and text sharp (one big step drops detail).
 */
async function resizePng(img: HTMLImageElement, width: number, height: number): Promise<Blob> {
  let source: CanvasImageSource = img;
  let w = img.naturalWidth;
  let h = img.naturalHeight;
  const steps: HTMLCanvasElement[] = [];
  while (w / 2 >= width && h / 2 >= height) {
    w = Math.round(w / 2);
    h = Math.round(h / 2);
    const step = document.createElement("canvas");
    step.width = w;
    step.height = h;
    const ctx = step.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(source, 0, 0, w, h);
    steps.push(step);
    source = step;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  for (const c of [...steps, canvas]) c.width = c.height = 0;
  if (!blob) throw new Error("Could not resize the picture.");
  return blob;
}

async function renderPreview(img: HTMLImageElement, format: FrameFormatName, slots: FrameSlot[]): Promise<Blob> {
  // The booth's picker shows one strip: for a two-strip sheet, its left strip.
  const { width, height } = previewSize(format);
  const area = slotArea(format);
  const k = width / area.width;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  slots.forEach((s, i) => {
    // Soft sample "photos", so the picker preview reads as a finished print.
    const g = ctx.createLinearGradient(s.x * k, s.y * k, (s.x + s.width) * k, (s.y + s.height) * k);
    g.addColorStop(0, ["#F6D7C8", "#CFE6EF", "#F7E3B5", "#D5ECDF"][i % 4]!);
    g.addColorStop(1, ["#E9B9A6", "#A9CFDF", "#EFCB86", "#AFD8C1"][i % 4]!);
    ctx.fillStyle = g;
    ctx.fillRect(s.x * k, s.y * k, s.width * k, s.height * k);
  });
  const sourceWidth = img.naturalWidth * (area.width / FRAME_SIZES[format].width);
  ctx.drawImage(img, 0, 0, sourceWidth, img.naturalHeight, 0, 0, width, height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("Could not make the preview.");
  return blob;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export function FrameEditor({ save, cancelHref, target, categorySuggestions, initial, fromDesign }: Props) {
  const [name, setName] = useState(initial?.name ?? "");
  const [categories, setCategories] = useState<string[]>(initial?.categories ?? []);
  const [schedule, setSchedule] = useState<ScheduleInput>(initial?.schedule ?? { from: "", until: "" });
  const [format, setFormat] = useState<FrameFormatName>(initial?.format ?? "strip");
  // Print types the current picture's shape allows (1:3 → strip; 2:3 → postcard or two strips).
  const [allowed, setAllowed] = useState<FrameFormatName[]>(
    initial ? (initial.format === "strip" ? ["strip"] : ["postcard", "strip-pair"]) : [],
  );
  const [slots, setSlots] = useState<FrameSlot[]>(initial?.slots ?? []);
  const [selected, setSelected] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(initial?.overlayUrl ?? null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [alpha, setAlpha] = useState<AlphaMap | null>(null);
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [boxTarget, setBoxTarget] = useState<"all" | "some">(
    target.kind === "photoboxes" ? (target.selected.length ? "some" : "all") : target.audience === "SELECTED" ? "some" : "all",
  );
  const [chosen, setChosen] = useState<string[]>(target.selected);
  const router = useRouter();
  const [drag, setDrag] = useState<Drag | null>(null);

  const size = FRAME_SIZES[format];
  /** Where boxes can go: the strip (left strip of a pair) or the whole postcard. */
  const area = slotArea(format);
  const scale = STAGE_HEIGHT / size.height;

  // Load the picture (new upload or the saved one) and map its transparency.
  useEffect(() => {
    if (!imageUrl) return;
    let cancelled = false;
    loadImage(imageUrl)
      .then((img) => {
        if (cancelled) return;
        setImage(img);
        setAlpha(readAlpha(img));
      })
      .catch((e: Error) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  // Revoke object URLs of replaced uploads.
  useEffect(() => {
    if (!imageUrl?.startsWith("blob:")) return;
    return () => URL.revokeObjectURL(imageUrl);
  }, [imageUrl]);

  const check = useMemo(() => checkSlots(format, slots), [format, slots]);
  const hidden = useMemo(
    () => (alpha ? slots.map((s, i) => (coverage(alpha, s) > 0.5 ? i + 1 : 0)).filter(Boolean) : []),
    [alpha, slots],
  );

  async function onFile(f: File | undefined) {
    setError(null);
    setMessage(null);
    if (!f) return;
    if (f.type !== "image/png") return setError("Upload a PNG file (with transparent holes where the photos go).");
    if (f.size > MAX_SOURCE_BYTES) return setError("This PNG is larger than 60 MB. Export it smaller (300 dpi is enough for print).");
    const sourceUrl = URL.createObjectURL(f);
    let source: HTMLImageElement;
    try {
      source = await loadImage(sourceUrl);
    } catch {
      URL.revokeObjectURL(sourceUrl);
      return setError("Could not read this PNG.");
    }
    const fits = formatsForImage(source.naturalWidth, source.naturalHeight);
    if (!fits.length) {
      URL.revokeObjectURL(sourceUrl);
      return setError(
        `This PNG is ${source.naturalWidth}×${source.naturalHeight} px. Use a 1:3 strip (e.g. 600×1800) or a 2:3 4×6 sheet (e.g. 1200×1800); bigger pictures of the same shape are scaled down for you.`,
      );
    }
    // Keep the chosen print type when the new picture allows it (e.g. replacing a two-strip picture).
    const next = fits.includes(format) ? format : fits[0]!;
    const target = FRAME_SIZES[next];
    let upload: File = f;
    let url = sourceUrl;
    let img = source;
    const resized = source.naturalWidth !== target.width || source.naturalHeight !== target.height;
    if (resized) {
      try {
        const blob = await resizePng(source, target.width, target.height);
        upload = new File([blob], f.name.replace(/\.png$/i, "") + `-${target.width}x${target.height}.png`, { type: "image/png" });
        url = URL.createObjectURL(upload);
        img = await loadImage(url);
      } catch (e) {
        URL.revokeObjectURL(sourceUrl);
        if (url !== sourceUrl) URL.revokeObjectURL(url);
        return setError(e instanceof Error ? e.message : "Could not resize the picture.");
      } finally {
        if (url !== sourceUrl) URL.revokeObjectURL(sourceUrl);
      }
    }
    if (upload.size > MAX_FRAME_PNG_BYTES) {
      URL.revokeObjectURL(url);
      return setError("Even at print size this PNG is larger than 8 MB. Simplify the picture or reduce its colours.");
    }
    const map = readAlpha(img);
    if (!map.transparent.some(Boolean)) {
      URL.revokeObjectURL(url);
      return setError("This PNG has no transparent areas, so it would cover the photos. Export it with transparent holes.");
    }
    setFile(upload);
    setAllowed(fits);
    setFormat(next);
    setImageUrl(url);
    setImage(img);
    setAlpha(map);
    setSelected(null);
    const note = resized ? `Scaled from ${source.naturalWidth}×${source.naturalHeight} to ${target.width}×${target.height} px for print. ` : "";
    // A new upload: find the holes right away (keeps existing boxes if none are found).
    const holes = detectHoles(map, next);
    if (holes.length) {
      setSlots(holes);
      setMessage(`${note}Found ${holes.length} photo ${holes.length === 1 ? "hole" : "holes"}. Adjust the boxes if needed.`);
    } else {
      const fitsArea = slotArea(next);
      setSlots((prev) => prev.filter((s) => s.x + s.width <= fitsArea.width && s.y + s.height <= fitsArea.height));
      setMessage(`${note}No clear photo holes found: add the photo boxes yourself.`);
    }
  }

  // Frame designer hand-off: use the design's print PNG as if it were uploaded, with its exact boxes.
  useEffect(() => {
    if (!fromDesign) return;
    let live = true;
    (async () => {
      const res = await fetch(fromDesign.url);
      if (!res.ok) throw new Error("Could not load the design. Save it again in the designer.");
      const blob = await res.blob();
      if (!live) return;
      await onFile(new File([blob], `${fromDesign.name || "design"}.png`, { type: "image/png" }));
      if (!live) return;
      setFormat(fromDesign.format);
      setSlots(fromDesign.slots);
      setName((n) => n || fromDesign.name.slice(0, MAX_FRAME_NAME_LENGTH));
      setMessage(`Made from the design "${fromDesign.name}". Check the name and categories, choose where to use it, then save.`);
    })().catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load the design."));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once for the design in the URL.
  }, [fromDesign?.id]);

  /** Switch between the print types this picture allows; the photo boxes are found again for the new area. */
  function changeFormat(next: FrameFormatName) {
    if (next === format || !allowed.includes(next)) return;
    setFormat(next);
    setSelected(null);
    const holes = alpha ? detectHoles(alpha, next) : [];
    const nextArea = slotArea(next);
    if (holes.length) {
      setSlots(holes);
      setMessage(`Found ${holes.length} photo ${holes.length === 1 ? "hole" : "holes"} for “${FRAME_SIZES[next].label}”.`);
    } else {
      setSlots((prev) => prev.filter((s) => s.x + s.width <= nextArea.width && s.y + s.height <= nextArea.height));
      setMessage(null);
    }
  }

  function detect() {
    if (!alpha) return;
    const holes = detectHoles(alpha, format);
    if (!holes.length) return setMessage("No clear photo holes found: add the photo boxes yourself.");
    setSlots(holes);
    setSelected(null);
    setMessage(`Found ${holes.length} photo ${holes.length === 1 ? "hole" : "holes"}.`);
  }

  function addSlot() {
    if (slots.length >= MAX_FRAME_SLOTS) return;
    const w = Math.round(area.width * 0.8);
    const h = Math.round(w * 0.75);
    const y = clamp(60 + slots.length * 60, 0, area.height - h);
    setSlots([...slots, { x: Math.round((area.width - w) / 2), y, width: w, height: h }]);
    setSelected(slots.length);
  }

  function removeSlot(i: number) {
    setSlots(slots.filter((_, j) => j !== i));
    setSelected(null);
  }

  function updateSlot(i: number, patch: Partial<FrameSlot>) {
    setSlots((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  }

  function onPointerDown(e: PointerEvent, index: number, mode: Drag["mode"]) {
    e.preventDefault();
    e.stopPropagation();
    setSelected(index);
    setDrag({ index, mode, startX: e.clientX, startY: e.clientY, start: slots[index]! });
    // Captured moves still bubble to the stage's handler.
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: PointerEvent) {
    const d = drag;
    if (!d) return;
    const dx = Math.round((e.clientX - d.startX) / scale);
    const dy = Math.round((e.clientY - d.startY) / scale);
    const s = d.start;
    let { x, y, width, height } = s;
    if (d.mode === "move") {
      x = clamp(s.x + dx, 0, area.width - s.width);
      y = clamp(s.y + dy, 0, area.height - s.height);
    } else {
      const right = s.x + s.width;
      const bottom = s.y + s.height;
      if (d.mode.includes("w")) x = clamp(s.x + dx, 0, right - MIN_SLOT_SIZE);
      if (d.mode.includes("n")) y = clamp(s.y + dy, 0, bottom - MIN_SLOT_SIZE);
      width = d.mode.includes("w") ? right - x : clamp(s.width + dx, MIN_SLOT_SIZE, area.width - s.x);
      height = d.mode.includes("n") ? bottom - y : clamp(s.height + dy, MIN_SLOT_SIZE, area.height - s.y);
    }
    updateSlot(d.index, { x, y, width, height });
  }

  function onPointerUp() {
    setDrag(null);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (selected === null) return;
    const s = slots[selected];
    if (!s) return;
    const step = e.shiftKey ? 10 : 1;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      updateSlot(selected, { x: clamp(s.x + m[0], 0, area.width - s.width), y: clamp(s.y + m[1], 0, area.height - s.height) });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      removeSlot(selected);
    }
  }

  function submit() {
    setError(null);
    if (!image) return setError("Upload the frame picture (PNG).");
    if (!name.trim()) return setError("Give the frame a name.");
    if (check.problems.length) return setError(check.problems.join(" "));
    if (boxTarget === "some" && chosen.length === 0) {
      return setError(target.kind === "photoboxes" ? "Pick at least one photobox, or choose “All photoboxes”." : "Pick at least one business, or publish to all.");
    }
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("name", name.trim());
        fd.set("format", format);
        fd.set("slots", JSON.stringify(slots));
        fd.set("categories", JSON.stringify(categories));
        fd.set("availableFrom", schedule.from);
        fd.set("availableUntil", schedule.until);
        if (file) fd.set("overlay", file);
        if (fromDesign) fd.set("designId", fromDesign.id);
        fd.set("preview", new File([await renderPreview(image, format, slots)], "preview.png", { type: "image/png" }));
        if (target.kind === "photoboxes") fd.set("photoboxIds", JSON.stringify(boxTarget === "some" ? chosen : []));
        else {
          fd.set("audience", boxTarget === "some" ? "SELECTED" : "ALL");
          fd.set("organizationIds", JSON.stringify(boxTarget === "some" ? chosen : []));
        }
        const result = await save(fd);
        if ("error" in result) setError(result.error);
        else router.push(`${cancelHref}?saved=${result.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Saving failed. Try again.");
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[auto_minmax(0,1fr)]">
      <Card className="w-fit max-w-full self-start">
        <CardTitle
          action={
            image ? (
              <label className="label flex cursor-pointer items-center gap-2 normal-case tracking-normal">
                <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} className="accent-ink" />
                Preview with photos
              </label>
            ) : null
          }
        >
          {image ? (
            <>
              {FRAME_SIZES[format].label} <span className="num font-normal text-muted">· {size.width}×{size.height} px</span>
            </>
          ) : (
            "Frame picture"
          )}
        </CardTitle>
        {/* Cutting mat: a faint grid, a ruler in print pixels along the top and left, crop marks on the sheet. */}
        <div
          className="-mx-1 overflow-x-auto border border-line bg-cream-200 px-3 pt-2 pb-5"
          style={{
            backgroundImage:
              "linear-gradient(rgb(169 162 148 / 0.22) 1px, transparent 1px), linear-gradient(90deg, rgb(169 162 148 / 0.22) 1px, transparent 1px)",
            backgroundSize: "16px 16px",
          }}
        >
          <div className="mx-auto grid w-fit" style={{ gridTemplateColumns: `28px ${size.width * scale}px`, gridTemplateRows: `22px ${STAGE_HEIGHT}px` }}>
            <span aria-hidden className="num self-end pb-1 text-[9px] text-muted">px</span>
            <Ruler length={size.width} scale={scale} />
            <Ruler length={size.height} scale={scale} vertical />
        <div
          tabIndex={0}
          role="application"
          aria-label="Frame editor: drag the photo boxes; arrow keys move the selected box, Delete removes it"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onPointerDown={() => setSelected(null)}
          onKeyDown={onKeyDown}
          className="crop relative select-none bg-[length:16px_16px] outline-none ring-1 ring-line-strong focus-visible:ring-2 focus-visible:ring-ink"
          style={{
            width: size.width * scale,
            height: STAGE_HEIGHT,
            touchAction: "none",
            backgroundImage: "conic-gradient(#ebe6da 25%, #fbfaf6 0 50%, #ebe6da 0 75%, #fbfaf6 0)",
          }}
        >
          {preview
            ? slots.map((s, i) => (
                <div
                  key={`p${i}`}
                  className="absolute"
                  style={{
                    left: s.x * scale,
                    top: s.y * scale,
                    width: s.width * scale,
                    height: s.height * scale,
                    background: `linear-gradient(135deg, ${["#F6D7C8", "#CFE6EF", "#F7E3B5", "#D5ECDF"][i % 4]}, ${["#E9B9A6", "#A9CFDF", "#EFCB86", "#AFD8C1"][i % 4]})`,
                  }}
                />
              ))
            : null}
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob / private image, drawn at print scale
            <img src={imageUrl} alt="" draggable={false} className="pointer-events-none absolute inset-0 h-full w-full" />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center text-xs text-muted">
              <p className="label text-ink">No picture yet</p>
              <p>
                PNG with transparent holes for the photos. Strip: 1:3 (600×1800 px); 4×6 sheet: 2:3 (1200×1800 px). Bigger pictures of the
                same shape are scaled down.
              </p>
            </div>
          )}
          {!preview
            ? slots.map((s, i) => {
                const color = SLOT_COLORS[i % SLOT_COLORS.length]!;
                const isSel = selected === i;
                return (
                  <div
                    key={i}
                    onPointerDown={(e) => onPointerDown(e, i, "move")}
                    className={cx("absolute cursor-move", isSel ? "z-20" : "z-10")}
                    style={{
                      left: s.x * scale,
                      top: s.y * scale,
                      width: s.width * scale,
                      height: s.height * scale,
                      background: `${color}33`,
                      outline: `${isSel ? 3 : 2}px solid ${color}`,
                    }}
                  >
                    <span className="num absolute top-0 left-0 px-1 text-[10px] leading-4 font-semibold text-paper" style={{ background: color }}>
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {isSel
                      ? (["nw", "ne", "sw", "se"] as const).map((corner) => (
                          <span
                            key={corner}
                            onPointerDown={(e) => onPointerDown(e, i, corner)}
                            className="absolute h-3 w-3 border-2 bg-paper"
                            style={{
                              borderColor: color,
                              cursor: corner === "nw" || corner === "se" ? "nwse-resize" : "nesw-resize",
                              ...(corner.includes("n") ? { top: -6 } : { bottom: -6 }),
                              ...(corner.includes("w") ? { left: -6 } : { right: -6 }),
                            }}
                          />
                        ))
                      : null}
                  </div>
                );
              })
            : null}
          {format === "strip-pair" && image ? (
            <>
              {/* The right strip repeats the photo boxes; the sheet is cut in the middle. */}
              {slots.map((s, i) => (
                <div
                  key={`b${i}`}
                  aria-hidden
                  className="pointer-events-none absolute border-2 border-dashed"
                  style={{
                    left: (s.x + STRIP_SIZE.width) * scale,
                    top: s.y * scale,
                    width: s.width * scale,
                    height: s.height * scale,
                    borderColor: SLOT_COLORS[i % SLOT_COLORS.length],
                  }}
                />
              ))}
              <div aria-hidden className="pointer-events-none absolute inset-y-0 z-30 border-l-2 border-dashed border-ink/60" style={{ left: STRIP_SIZE.width * scale }}>
                <span className="num absolute top-1 left-1 bg-ink px-1 text-[9px] leading-4 tracking-[0.08em] text-paper uppercase">Cut</span>
              </div>
            </>
          ) : null}
        </div>
          </div>
        </div>
        {image ? (
          <p className="mt-3 max-w-[440px] text-xs text-muted">
            {format === "strip"
              ? "Printed twice side by side on a 4×6 sheet and cut into two identical strips."
              : format === "strip-pair"
                ? "Cut in the middle into two strips. Place the photo boxes on the left strip; the right strip gets the same photos in the same places (dashed)."
                : "Printed as one 4×6 photo, not cut."}
          </p>
        ) : null}
        <label className={buttonClass("secondary", "mt-4 w-full cursor-pointer")}>
          {image ? "Replace picture…" : "Upload PNG…"}
          <input type="file" accept="image/png" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        </label>
      </Card>

      <div className="grid content-start gap-6">
        <Card>
          <CardTitle>Details</CardTitle>
          <div className="grid gap-4">
            <Field label="Name" hint="Guests see this name in the booth's frame picker.">
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={MAX_FRAME_NAME_LENGTH} required className={inputClass} placeholder="e.g. Wedding Gold" />
            </Field>
            <fieldset>
              <legend className="label mb-1.5 block text-ink">How it prints</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {FRAME_FORMATS.map((f) => {
                  const enabled = allowed.includes(f);
                  return (
                    <label
                      key={f}
                      className={cx(
                        "flex cursor-pointer gap-2 p-3 text-sm ring-1 ring-inset",
                        format === f && image ? "bg-cream ring-2 ring-ink" : "ring-line-strong",
                        !enabled && "cursor-not-allowed opacity-50",
                      )}
                    >
                      <input
                        type="radio"
                        name="print-type"
                        value={f}
                        checked={format === f && Boolean(image)}
                        disabled={!enabled}
                        onChange={() => changeFormat(f)}
                        className="mt-0.5 accent-ink"
                      />
                      <span>
                        <span className="block font-semibold text-ink">{FRAME_SIZES[f].label}</span>
                        <span className="block text-xs text-muted">{FRAME_SIZES[f].hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <span className="mt-1 block text-xs text-muted">
                {image
                  ? allowed.length > 1
                    ? "This 4×6 picture can print as one postcard or as two different strips."
                    : "A 1:3 picture is a single strip; upload a 2:3 (4×6) picture for the other options."
                  : "Upload the picture first: its shape decides which options fit."}
              </span>
            </fieldset>
            <CategoryInput value={categories} onChange={setCategories} suggestions={categorySuggestions} />
            <ScheduleFields value={schedule} onChange={setSchedule} />
          </div>
        </Card>

        <Card>
          <CardTitle
            action={
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" onClick={detect} disabled={!alpha} className="min-h-8 px-3 py-1 text-xs">
                  Detect holes
                </Button>
                <Button type="button" variant="secondary" onClick={() => setSlots(sortSlotsReadingOrder(slots))} disabled={slots.length < 2} className="min-h-8 px-3 py-1 text-xs">
                  Number top → bottom
                </Button>
                <Button type="button" onClick={addSlot} disabled={!image || slots.length >= MAX_FRAME_SLOTS} className="min-h-8 px-3 py-1 text-xs">
                  Add photo box
                </Button>
              </div>
            }
          >
            Photo boxes <span className="num font-normal text-muted">{slots.length}/{MAX_FRAME_SLOTS}</span>
          </CardTitle>
          <p className="-mt-2 mb-4 text-sm text-muted">
            The booth takes one photo per box, in this order, and puts it under your picture. Drag a box to move it, drag its corners to
            resize; arrow keys nudge the selected box (Shift = 10 px).
          </p>
          {message ? <p className="mb-3 border-l-2 border-accent bg-accent-50 px-3 py-2 text-sm text-accent-600">{message}</p> : null}
          {slots.length ? (
            <ol className="border-t border-ink">
              {slots.map((s, i) => (
                <li
                  key={i}
                  className={cx("flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-2 py-2", selected === i && "bg-cream")}
                >
                  <button type="button" onClick={() => setSelected(i)} className="flex w-24 items-center gap-2 text-sm font-medium text-ink">
                    <span className="h-3 w-1.5" style={{ background: SLOT_COLORS[i % SLOT_COLORS.length] }} />
                    <span className="num text-xs text-muted">{String(i + 1).padStart(2, "0")}</span>
                    Photo
                  </button>
                  {(["x", "y", "width", "height"] as const).map((k) => (
                    <label key={k} className="label flex items-center gap-1.5">
                      {k === "width" ? "W" : k === "height" ? "H" : k.toUpperCase()}
                      <input
                        type="number"
                        value={s[k]}
                        min={0}
                        onFocus={() => setSelected(i)}
                        onChange={(e) => {
                          const v = Math.round(Number(e.target.value));
                          if (Number.isFinite(v)) updateSlot(i, { [k]: v });
                        }}
                        className="num w-16 bg-paper px-1.5 py-1 text-xs text-ink ring-1 ring-line-strong ring-inset focus:ring-2 focus:ring-ink focus:outline-none"
                      />
                    </label>
                  ))}
                  <button type="button" onClick={() => removeSlot(i)} className="ml-auto text-xs font-medium text-bad underline-offset-4 hover:underline">
                    Remove
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">{image ? "No photo boxes yet." : "Upload the picture first."}</p>
          )}
          {check.problems.length || check.warnings.length || hidden.length ? (
            <ul className="mt-4 grid gap-1 text-sm">
              {check.problems.map((p) => (
                <li key={p} className="text-bad">✕ {p}</li>
              ))}
              {hidden.map((n) => (
                <li key={`h${n}`} className="text-warn-700">▲ Photo {n} is mostly covered by the picture: guests won&apos;t see much of it.</li>
              ))}
              {check.warnings.map((w) => (
                <li key={w} className="text-warn-700">▲ {w}</li>
              ))}
            </ul>
          ) : null}
        </Card>

        <Card>
          <CardTitle>{target.kind === "photoboxes" ? "Which photoboxes show it" : "Who can use it"}</CardTitle>
          <div className="grid gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" name="target" checked={boxTarget === "all"} onChange={() => setBoxTarget("all")} className="accent-ink" />
              {target.kind === "photoboxes" ? "All photoboxes (including new ones)" : "Every business"}
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="target" checked={boxTarget === "some"} onChange={() => setBoxTarget("some")} className="accent-ink" />
              {target.kind === "photoboxes" ? "Only these photoboxes" : "Only these businesses"}
            </label>
            {boxTarget === "some" ? (
              target.options.length ? (
                <div className="ml-6 grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2">
                  {target.options.map((o) => (
                    <label key={o.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={chosen.includes(o.id)}
                        onChange={(e) => setChosen(e.target.checked ? [...chosen, o.id] : chosen.filter((id) => id !== o.id))}
                        className="accent-ink"
                      />
                      {o.name}
                    </label>
                  ))}
                </div>
              ) : (
                <p className="ml-6 text-muted">{target.kind === "photoboxes" ? "No photoboxes yet: activate one first." : "No businesses yet."}</p>
              )
            ) : null}
          </div>
        </Card>

        <div className="grid gap-3">
          <FormError message={error} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" onClick={submit} disabled={pending || !image}>
              {pending ? "Saving…" : initial ? "Save changes" : "Save frame"}
            </Button>
            <Link href={cancelHref} className={buttonClass("ghost")}>
              Cancel
            </Link>
            <p className="text-xs text-muted">Booths download new and changed frames within about 5 minutes.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Optional dates (WIB, both days included) when booths show this frame, e.g. Christmas frames only in December. */
function ScheduleFields({ value, onChange }: { value: ScheduleInput; onChange: (v: ScheduleInput) => void }) {
  const on = Boolean(value.from || value.until);
  return (
    <fieldset className="space-y-2" data-testid="frame-schedule">
      <legend className="label text-ink">Schedule (optional)</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-xs text-muted">
          <span className="mb-1 block">Show from</span>
          <input
            type="date"
            value={value.from}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            data-testid="schedule-from"
            className={cx(inputClass, "num")}
          />
        </label>
        <label className="block text-xs text-muted">
          <span className="mb-1 block">Until (last day)</span>
          <input
            type="date"
            value={value.until}
            min={value.from || undefined}
            onChange={(e) => onChange({ ...value, until: e.target.value })}
            data-testid="schedule-until"
            className={cx(inputClass, "num")}
          />
        </label>
      </div>
      <p className="text-xs text-muted">
        {on ? (
          <>
            Booths show this frame only on these days (WIB) and hide it on their own outside them.{" "}
            <button type="button" className="font-medium text-ink underline underline-offset-4 hover:text-bad" onClick={() => onChange({ from: "", until: "" })}>
              Clear dates
            </button>
          </>
        ) : (
          "Leave empty to show it all the time. Example: a Christmas frame from 1 to 31 December."
        )}
      </p>
    </fieldset>
  );
}

/** Ruler along the cutting mat, in print pixels: a tick every 50 px, a number every 300 px. */
function Ruler({ length, scale, vertical = false }: { length: number; scale: number; vertical?: boolean }) {
  const ticks = Array.from({ length: Math.floor(length / 50) + 1 }, (_, i) => i * 50);
  const size = length * scale;
  const depth = vertical ? 28 : 22;
  return (
    <svg
      aria-hidden
      width={vertical ? depth : size}
      height={vertical ? size : depth}
      className="overflow-visible text-muted"
      fontFamily="var(--font-mono)"
      fontSize="8"
    >
      {ticks.map((t) => {
        const at = Math.round(t * scale) + 0.5;
        const long = t % 300 === 0;
        const len = long ? 9 : t % 100 === 0 ? 5 : 3;
        const last = t === ticks[ticks.length - 1] && t !== 0;
        return (
          <g key={t}>
            {vertical ? (
              <line x1={depth - len} x2={depth} y1={at} y2={at} stroke="currentColor" />
            ) : (
              <line y1={depth - len} y2={depth} x1={at} x2={at} stroke="currentColor" />
            )}
            {long ? (
              vertical ? (
                <text x={depth - 11} y={at + (t === 0 ? 7 : last ? -2 : 3)} textAnchor="end" fill="currentColor">
                  {t}
                </text>
              ) : (
                <text x={at + (last ? -2 : 2)} y={depth - 11} textAnchor={last ? "end" : "start"} fill="currentColor">
                  {t}
                </text>
              )
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
