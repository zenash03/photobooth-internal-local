"use client";

import { DESIGN_FONTS, sheetSize, sheetSlots, type DesignDoc, type DesignElement } from "@memori-abadi/contracts";
import { memo } from "react";
import { iconDataUrl } from "./icons";

/**
 * A small, faithful picture of a design (template cards, without the canvas): the same fonts,
 * colours, icons and pictures; picture adjustments are left out. Grey boxes stand for the photos,
 * unless `photos` has pictures to put in them (repeated when there are fewer than boxes).
 */
export const DesignPreview = memo(function DesignPreview({
  doc,
  assetUrls,
  photos,
  className = "h-40",
}: {
  doc: DesignDoc;
  assetUrls: Record<string, string>;
  photos?: readonly string[];
  className?: string;
}) {
  const { width, height } = sheetSize(doc.format);
  const under = doc.elements.filter((e) => e.behindPhotos && !e.hidden);
  const over = doc.elements.filter((e) => !e.behindPhotos && !e.hidden);
  const bg = doc.background.image ? assetUrls[doc.background.image.assetId] : undefined;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-hidden>
      <rect width={width} height={height} fill={doc.background.color} />
      {bg ? <image href={bg} width={width} height={height} preserveAspectRatio="xMidYMid slice" /> : null}
      {under.map((e) => (
        <Element key={e.id} el={e} assetUrls={assetUrls} />
      ))}
      {sheetSlots(doc.format, doc.slots).map((s, i) =>
        photos?.length ? (
          <image key={i} href={photos[i % photos.length]!} x={s.x} y={s.y} width={s.width} height={s.height} preserveAspectRatio="xMidYMid slice" />
        ) : (
          <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill="#cfc6bc" />
        ),
      )}
      {over.map((e) => (
        <Element key={e.id} el={e} assetUrls={assetUrls} />
      ))}
    </svg>
  );
});

function starPoints(w: number, h: number) {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 ? 0.4 : 1;
    pts.push(`${w / 2 + Math.cos(a) * (w / 2) * rad},${h / 2 + Math.sin(a) * (h / 2) * rad}`);
  }
  return pts.join(" ");
}

const HEART = "M50 90 C22 68 3 52 3 30 C3 14 15 3 29 3 C38 3 46 8 50 16 C54 8 62 3 71 3 C85 3 97 14 97 30 C97 52 78 68 50 90 Z";

function Element({ el, assetUrls }: { el: DesignElement; assetUrls: Record<string, string> }) {
  const t = `translate(${el.x} ${el.y}) rotate(${el.rotation})`;
  const { width: w, height: h } = el;
  switch (el.type) {
    case "shape": {
      const paint = { fill: el.fill ?? "none", stroke: el.stroke ?? "none", strokeWidth: el.stroke ? el.strokeWidth : 0 };
      return (
        <g transform={t} opacity={el.opacity}>
          {el.shape === "rect" ? <rect width={w} height={h} rx={Math.min(el.cornerRadius, w / 2, h / 2)} {...paint} /> : null}
          {el.shape === "ellipse" ? <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} {...paint} /> : null}
          {el.shape === "triangle" ? <polygon points={`${w / 2},0 ${w},${h} 0,${h}`} {...paint} /> : null}
          {el.shape === "star" ? <polygon points={starPoints(w, h)} {...paint} /> : null}
          {el.shape === "heart" ? <path d={HEART} transform={`scale(${w / 100} ${h / 92})`} {...paint} strokeWidth={el.stroke ? el.strokeWidth / (w / 100) : 0} /> : null}
          {el.shape === "line" ? <line x1={0} y1={h / 2} x2={w} y2={h / 2} stroke={el.stroke ?? el.fill ?? "#000"} strokeWidth={Math.max(1, el.strokeWidth)} strokeLinecap="round" /> : null}
        </g>
      );
    }
    case "text": {
      const lines = el.text.split("\n");
      const anchor = el.align === "left" ? "start" : el.align === "right" ? "end" : "middle";
      const x = el.align === "left" ? 0 : el.align === "right" ? w : w / 2;
      return (
        <g transform={t} opacity={el.opacity}>
          <text
            fontFamily={DESIGN_FONTS[el.font].family}
            fontSize={el.fontSize}
            fontWeight={el.bold ? 700 : 400}
            fontStyle={el.italic ? "italic" : "normal"}
            letterSpacing={el.letterSpacing}
            fill={el.fill}
            stroke={el.stroke && el.strokeWidth ? el.stroke : "none"}
            strokeWidth={el.stroke ? el.strokeWidth : 0}
            paintOrder="stroke"
            textAnchor={anchor}
          >
            {lines.map((line, i) => (
              <tspan key={i} x={x} y={el.fontSize * (0.92 + i * 1.15)}>
                {line || " "}
              </tspan>
            ))}
          </text>
        </g>
      );
    }
    case "icon":
      return <image href={iconDataUrl(el.icon, el.color, el.lineWidth)} transform={t} width={w} height={h} opacity={el.opacity} />;
    case "image": {
      const src = assetUrls[el.assetId];
      return src ? (
        <image href={src} transform={t} width={w} height={h} opacity={el.opacity} preserveAspectRatio="none" />
      ) : (
        <rect transform={t} width={w} height={h} fill="#e9dfd3" />
      );
    }
  }
}
