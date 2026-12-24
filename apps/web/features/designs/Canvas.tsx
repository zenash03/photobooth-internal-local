"use client";

import {
  hasFilters,
  sheetSize,
  sheetSlots,
  type DesignDoc,
  type DesignElement,
  type DesignFilters,
  type FrameSlot,
} from "@memori-abadi/contracts";
import Konva from "konva";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from "react";
import { Ellipse, Group, Image as KImage, Layer, Line, Path, Rect, Stage, Star, Text, Transformer } from "react-konva";
import { DESIGN_FONTS } from "@memori-abadi/contracts";
import { iconDataUrl } from "./icons";

/** Selection: an element id, or `slot-<n>` for a photo box. */
export type Selection = string | null;
export const slotKey = (i: number) => `slot-${i}`;
export const slotIndex = (sel: Selection) => (sel?.startsWith("slot-") ? Number(sel.slice(5)) : -1);

export type CanvasHandle = {
  /** The print PNG: exact sheet size, photo boxes transparent, no editor marks. */
  exportPng: () => Promise<Blob>;
  /** A small JPEG for the drafts list, with grey boxes where the photos go. */
  thumbnail: () => Promise<Blob>;
};

type Props = {
  doc: DesignDoc;
  assetUrls: Record<string, string>;
  selected: Selection;
  onSelect: (sel: Selection) => void;
  onElement: (id: string, patch: Partial<DesignElement>) => void;
  onSlot: (index: number, slot: FrameSlot) => void;
  /** Screen pixels per print pixel. */
  scale: number;
  /** Double-click on text: focus its text box in the side panel. */
  onEditText: (id: string) => void;
};

const HEART = "M50 90 C22 68 3 52 3 30 C3 14 15 3 29 3 C38 3 46 8 50 16 C54 8 62 3 71 3 C85 3 97 14 97 30 C97 52 78 68 50 90 Z";

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

const imageCache = new Map<string, Promise<HTMLImageElement>>();

function loadImage(src: string): Promise<HTMLImageElement> {
  let p = imageCache.get(src);
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => {
        imageCache.delete(src);
        reject(new Error(`Could not load ${src}`));
      };
      img.src = src;
    });
    imageCache.set(src, p);
  }
  return p;
}

function useImage(src: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<{ src: string; el: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!src) return;
    let live = true;
    loadImage(src).then(
      (el) => live && setImg({ src, el }),
      () => live && setImg(null),
    );
    return () => {
      live = false;
    };
  }, [src]);
  return src && img?.src === src ? img.el : null;
}

/** Waits until every picture the design uses has loaded (before exporting). */
export async function preloadDesign(doc: DesignDoc, assetUrls: Record<string, string>): Promise<void> {
  const srcs: string[] = [];
  if (doc.background.image) {
    const u = assetUrls[doc.background.image.assetId];
    if (u) srcs.push(u);
  }
  for (const e of doc.elements) {
    if (e.type === "image" && assetUrls[e.assetId]) srcs.push(assetUrls[e.assetId]!);
    if (e.type === "icon") srcs.push(iconDataUrl(e.icon, e.color, e.lineWidth));
  }
  await Promise.all(srcs.map((s) => loadImage(s).catch(() => null)));
}

function konvaFilters(f: DesignFilters) {
  const list: Konva.Filter[] = [];
  if (f.brightness) list.push(Konva.Filters.Brighten);
  if (f.contrast) list.push(Konva.Filters.Contrast);
  if (f.saturation) list.push(Konva.Filters.HSL);
  if (f.blur) list.push(Konva.Filters.Blur);
  if (f.grayscale) list.push(Konva.Filters.Grayscale);
  return list;
}

/** A picture with Canva-style adjustments (Konva filters need a cached bitmap, made at print size). */
function FilteredImage(props: {
  image: HTMLImageElement;
  width: number;
  height: number;
  filters: DesignFilters;
  crop?: { x: number; y: number; width: number; height: number };
}) {
  const ref = useRef<Konva.Image>(null);
  const { filters: f, width, height, image, crop } = props;
  const key = `${f.brightness}|${f.contrast}|${f.saturation}|${f.blur}|${f.grayscale}|${width}|${height}|${crop?.x}|${crop?.y}`;
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (hasFilters(f)) {
      node.cache({ pixelRatio: 1 });
    } else {
      node.clearCache();
    }
    node.getLayer()?.batchDraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` lists every input of the cached bitmap.
  }, [key, image]);
  return (
    <KImage
      ref={ref}
      image={image}
      width={width}
      height={height}
      {...(crop ? { crop } : {})}
      filters={konvaFilters(f)}
      brightness={f.brightness / 100}
      contrast={f.contrast}
      saturation={f.saturation / 100}
      blurRadius={f.blur}
      listening
    />
  );
}

/** Crop that fills a box with the picture, like CSS object-fit: cover. */
function coverCrop(img: HTMLImageElement, w: number, h: number) {
  const ratio = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const cw = w / ratio;
  const ch = h / ratio;
  return { x: (img.naturalWidth - cw) / 2, y: (img.naturalHeight - ch) / 2, width: cw, height: ch };
}

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

function Body({ el, assetUrls }: { el: DesignElement; assetUrls: Record<string, string> }) {
  const iconSrc = el.type === "icon" ? iconDataUrl(el.icon, el.color, el.lineWidth) : null;
  const assetSrc = el.type === "image" ? (assetUrls[el.assetId] ?? null) : null;
  const icon = useImage(iconSrc);
  const picture = useImage(assetSrc);
  const { width: w, height: h } = el;

  switch (el.type) {
    case "shape": {
      const paint = { ...(el.fill ? { fill: el.fill } : {}), ...(el.stroke ? { stroke: el.stroke, strokeWidth: el.strokeWidth } : { strokeWidth: 0 }) };
      if (el.shape === "rect") return <Rect width={w} height={h} cornerRadius={Math.min(el.cornerRadius, w / 2, h / 2)} {...paint} />;
      if (el.shape === "ellipse") return <Ellipse x={w / 2} y={h / 2} radiusX={w / 2} radiusY={h / 2} {...paint} />;
      if (el.shape === "triangle") return <Line points={[w / 2, 0, w, h, 0, h]} closed {...paint} />;
      if (el.shape === "star") {
        return <Star x={w / 2} y={h / 2} numPoints={5} innerRadius={w * 0.2} outerRadius={w / 2} scaleY={h / w} {...paint} />;
      }
      if (el.shape === "heart") return <Path data={HEART} scaleX={w / 100} scaleY={h / 92} {...paint} />;
      return (
        <Line
          points={[0, h / 2, w, h / 2]}
          stroke={el.stroke ?? el.fill ?? "#000000"}
          strokeWidth={Math.max(1, el.strokeWidth)}
          lineCap="round"
          hitStrokeWidth={Math.max(30, el.strokeWidth)}
        />
      );
    }
    case "text": {
      const font = DESIGN_FONTS[el.font];
      const style = [el.italic ? "italic" : "", el.bold ? "bold" : ""].join(" ").trim() || "normal";
      return (
        <Text
          text={el.text || " "}
          width={w}
          fontFamily={font.family}
          fontSize={el.fontSize}
          fontStyle={style}
          align={el.align}
          letterSpacing={el.letterSpacing}
          fill={el.fill}
          {...(el.stroke && el.strokeWidth ? { stroke: el.stroke, strokeWidth: el.strokeWidth } : { strokeWidth: 0 })}
          fillAfterStrokeEnabled
          lineHeight={1.15}
        />
      );
    }
    case "icon":
      return icon ? <KImage image={icon} width={w} height={h} /> : <Rect width={w} height={h} fill="#00000010" />;
    case "image":
      return picture ? (
        <FilteredImage image={picture} width={w} height={h} filters={el.filters} />
      ) : (
        <Rect width={w} height={h} fill="#e9dfd3" stroke="#c94621" strokeWidth={2} dash={[12, 8]} />
      );
  }
}

function ElementNode(props: {
  el: DesignElement;
  assetUrls: Record<string, string>;
  onSelect: (id: string) => void;
  onElement: Props["onElement"];
  onEditText: (id: string) => void;
}) {
  const { el, onSelect, onElement } = props;
  return (
    <Group
      id={el.id}
      x={el.x}
      y={el.y}
      width={el.width}
      height={el.height}
      rotation={el.rotation}
      opacity={el.opacity}
      visible={!el.hidden}
      draggable={!el.locked}
      onMouseDown={() => onSelect(el.id)}
      onTap={() => onSelect(el.id)}
      onDblClick={() => el.type === "text" && props.onEditText(el.id)}
      onDblTap={() => el.type === "text" && props.onEditText(el.id)}
      onDragEnd={(e) => onElement(el.id, { x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
    >
      <Body el={el} assetUrls={props.assetUrls} />
    </Group>
  );
}

// ---------------------------------------------------------------------------
// Stage
// ---------------------------------------------------------------------------

export const DesignCanvas = forwardRef<CanvasHandle, Props>(function DesignCanvas(props, ref) {
  const { doc, assetUrls, selected, onSelect, onElement, onSlot, scale } = props;
  const { width: W, height: H } = sheetSize(doc.format);
  const stageRef = useRef<Konva.Stage>(null);
  const trRef = useRef<Konva.Transformer>(null);
  const placeholderRef = useRef<Konva.Layer>(null);
  const [exporting, setExporting] = useState(false);

  const bgSrc = doc.background.image ? (assetUrls[doc.background.image.assetId] ?? null) : null;
  const bg = useImage(bgSrc);
  const allSlots = useMemo(() => sheetSlots(doc.format, doc.slots), [doc.format, doc.slots]);
  const under = doc.elements.filter((e) => e.behindPhotos);
  const over = doc.elements.filter((e) => !e.behindPhotos);
  const selectedEl = doc.elements.find((e) => e.id === selected) ?? null;
  const selectedSlot = slotIndex(selected);

  // Attach the resize/rotate handles to whatever is selected.
  useEffect(() => {
    const tr = trRef.current;
    const stage = stageRef.current;
    if (!tr || !stage) return;
    const node = selected && !exporting ? stage.findOne(`#${selected}`) : null;
    const usable = node && !(selectedEl && (selectedEl.locked || selectedEl.hidden));
    tr.nodes(usable ? [node] : []);
    tr.getLayer()?.batchDraw();
  }, [selected, selectedEl, doc, exporting]);

  useImperativeHandle(ref, () => {
    /** Draws the stage at print size with no editor marks, then puts it back. */
    const renderPrint = (): HTMLCanvasElement => {
      const stage = stageRef.current!;
      const tr = trRef.current!;
      const keep = tr.nodes();
      const prev = { w: stage.width(), h: stage.height(), s: stage.scaleX() };
      tr.nodes([]);
      placeholderRef.current?.hide();
      const marks = stage.find(".slot-mark");
      marks.forEach((n) => n.hide());
      stage.size({ width: W, height: H });
      stage.scale({ x: 1, y: 1 });
      try {
        return stage.toCanvas({ x: 0, y: 0, width: W, height: H, pixelRatio: 1 });
      } finally {
        stage.size({ width: prev.w, height: prev.h });
        stage.scale({ x: prev.s, y: prev.s });
        placeholderRef.current?.show();
        marks.forEach((n) => n.show());
        tr.nodes(keep);
        stage.batchDraw();
      }
    };
    const toBlob = (c: HTMLCanvasElement, type: string, quality?: number) =>
      new Promise<Blob>((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not render the design."))), type, quality));
    const settle = async () => {
      setExporting(true);
      await preloadDesign(doc, assetUrls);
      // Let React draw loaded pictures and Konva refresh filter caches.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    };
    return {
      async exportPng() {
        await settle();
        try {
          return await toBlob(renderPrint(), "image/png");
        } finally {
          setExporting(false);
        }
      },
      async thumbnail() {
        await settle();
        try {
          const print = renderPrint();
          const th = 360;
          const tw = Math.round((W / H) * th);
          const c = document.createElement("canvas");
          c.width = tw;
          c.height = th;
          const ctx = c.getContext("2d")!;
          const k = th / H;
          ctx.fillStyle = "#d9d2cb";
          for (const s of allSlots) ctx.fillRect(s.x * k, s.y * k, s.width * k, s.height * k);
          ctx.drawImage(print, 0, 0, tw, th);
          return await toBlob(c, "image/jpeg", 0.82);
        } finally {
          setExporting(false);
        }
      },
    };
  }, [W, H, doc, assetUrls, allSlots]);

  const deselectOnEmpty = (e: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    const name = e.target.name();
    if (e.target === e.target.getStage() || name === "sheet-bg") onSelect(null);
  };

  const onTransformEnd = () => {
    const node = trRef.current?.nodes()[0];
    if (!node || !selected) return;
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scale({ x: 1, y: 1 });
    const idx = slotIndex(selected);
    if (idx >= 0) {
      onSlot(idx, {
        x: Math.round(node.x()),
        y: Math.round(node.y()),
        width: Math.max(60, Math.round(node.width() * sx)),
        height: Math.max(60, Math.round(node.height() * sy)),
      });
      return;
    }
    const el = doc.elements.find((e) => e.id === selected);
    if (!el) return;
    const width = Math.max(4, Math.round(el.width * sx));
    const height = Math.max(1, Math.round(el.height * sy));
    const patch: Partial<DesignElement> = { x: Math.round(node.x()), y: Math.round(node.y()), rotation: Math.round(node.rotation() * 10) / 10, width, height };
    if (el.type === "text") {
      const fontSize = Math.min(600, Math.max(8, Math.round(el.fontSize * (Math.abs(sy - 1) > 0.001 ? sy : 1))));
      onElement(el.id, { ...patch, fontSize, height: Math.round(el.height * (fontSize / el.fontSize)) } as Partial<DesignElement>);
    } else {
      onElement(el.id, patch);
    }
  };

  const keepRatio = selectedEl?.type === "image" || selectedEl?.type === "icon" || (selectedEl?.type === "shape" && selectedEl.shape === "star");
  const anchors =
    selectedEl?.type === "shape" && selectedEl.shape === "line"
      ? ["middle-left", "middle-right"]
      : selectedEl?.type === "text"
        ? ["top-left", "top-right", "bottom-left", "bottom-right", "middle-left", "middle-right"]
        : undefined;

  return (
    <Stage
      ref={stageRef as RefObject<Konva.Stage>}
      width={Math.round(W * scale)}
      height={Math.round(H * scale)}
      scaleX={scale}
      scaleY={scale}
      onMouseDown={deselectOnEmpty}
      onTouchStart={deselectOnEmpty}
      className="touch-none"
    >
      {/* Where the guest photos will be (editor only). */}
      <Layer ref={placeholderRef} listening={false}>
        <Rect width={W} height={H} fill="#f3eee8" />
        {allSlots.map((s, i) => {
          const copy = i >= doc.slots.length;
          const n = (i % doc.slots.length) + 1;
          return (
            <Group key={i} x={s.x} y={s.y}>
              <Rect width={s.width} height={s.height} fill={copy ? "#ddd5cc" : "#cfc6bc"} />
              <Text
                width={s.width}
                height={s.height}
                align="center"
                verticalAlign="middle"
                text={copy ? `Photo ${n}\n(copy)` : `Photo ${n}`}
                fontFamily="Poppins, sans-serif"
                fontSize={Math.max(18, Math.min(s.width, s.height) / 7)}
                fill="#7a7069"
              />
            </Group>
          );
        })}
      </Layer>

      {/* Background and everything under the photos, with the photo boxes cut out. */}
      <Layer>
        <Rect name="sheet-bg" width={W} height={H} fill={doc.background.color} />
        {bg && doc.background.image ? (
          <Group listening={false}>
            <FilteredImage image={bg} width={W} height={H} crop={coverCrop(bg, W, H)} filters={doc.background.image.filters} />
          </Group>
        ) : null}
        {under.map((el) => (
          <ElementNode key={el.id} el={el} assetUrls={assetUrls} onSelect={onSelect} onElement={onElement} onEditText={props.onEditText} />
        ))}
        {allSlots.map((s, i) => (
          <Rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill="#000000" globalCompositeOperation="destination-out" listening={false} />
        ))}
      </Layer>

      {/* Photo boxes (movable) and everything on top of the photos. */}
      <Layer>
        {doc.slots.map((s, i) => (
          <Rect
            key={i}
            id={slotKey(i)}
            name="slot-mark"
            x={s.x}
            y={s.y}
            width={s.width}
            height={s.height}
            fill="rgba(0,0,0,0)"
            stroke={selectedSlot === i ? "#e4572e" : "#2e86ab"}
            strokeWidth={2 / scale}
            dash={[10 / scale, 6 / scale]}
            draggable
            onMouseDown={() => onSelect(slotKey(i))}
            onTap={() => onSelect(slotKey(i))}
            onDragEnd={(e) => onSlot(i, { ...s, x: Math.round(e.target.x()), y: Math.round(e.target.y()) })}
          />
        ))}
        {over.map((el) => (
          <ElementNode key={el.id} el={el} assetUrls={assetUrls} onSelect={onSelect} onElement={onElement} onEditText={props.onEditText} />
        ))}
        {doc.format === "strip-pair" ? (
          <Line name="slot-mark" points={[W / 2, 0, W / 2, H]} stroke="#e4572e" strokeWidth={2 / scale} dash={[14 / scale, 10 / scale]} listening={false} />
        ) : null}
        <Transformer
          ref={trRef}
          rotateEnabled={selectedSlot < 0}
          keepRatio={keepRatio}
          {...(anchors ? { enabledAnchors: anchors } : {})}
          anchorSize={10}
          borderStroke="#e4572e"
          anchorStroke="#e4572e"
          anchorCornerRadius={5}
          rotationSnaps={[0, 45, 90, 135, 180, 225, 270, 315]}
          boundBoxFunc={(oldBox, box) => (Math.abs(box.width) < 6 || Math.abs(box.height) < 2 ? oldBox : box)}
          onTransformEnd={onTransformEnd}
        />
      </Layer>
    </Stage>
  );
});
