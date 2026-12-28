"use client";

import { useEffect, useState } from "react";
import type { GalleryPhotoView } from "@/lib/server/gallery/service";

/** Buttons on the dark viewer: outline in paper, solid paper for the download. */
const DARK_BASE = "inline-flex min-h-10 items-center justify-center px-3.5 py-1.5 text-sm font-medium transition-colors";
const DARK_OUTLINE = `${DARK_BASE} text-paper ring-1 ring-inset ring-paper/40 hover:bg-paper hover:text-ink`;
const DARK_SOLID = `${DARK_BASE} bg-paper text-ink hover:bg-brand hover:text-paper`;
const DARK_TEXT = `${DARK_BASE} px-2 text-paper/75 underline-offset-4 hover:text-paper hover:underline`;

type Props = {
  photos: GalleryPhotoView[];
  startIndex?: number;
  onClose: () => void;
};

function kindLabel(kind: "ORIGINAL" | "FRAMED"): string {
  return kind === "FRAMED" ? "Framed" : "Original";
}

export function GallerySlideshow({ photos, startIndex = 0, onClose }: Props) {
  const [index, setIndex] = useState(startIndex % Math.max(photos.length, 1));
  const [paused, setPaused] = useState(false);
  const photo = photos[index];

  useEffect(() => {
    if (paused || photos.length < 2) return;
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % photos.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [paused, photos.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % photos.length);
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose, photos.length]);

  if (!photo) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Slideshow" className="fixed inset-0 z-50 flex flex-col bg-ink">
      <div className="relative min-h-0 flex-1 p-3 sm:p-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photo.photoId}
          src={photo.viewUrl}
          alt=""
          className="h-full w-full object-contain animate-[galleryFade_500ms_ease-out]"
          referrerPolicy="no-referrer"
        />
      </div>

      <div className="order-first flex shrink-0 items-center justify-between gap-3 border-b border-paper/20 px-4 py-3 sm:px-6">
        <div className="min-w-0 text-paper">
          <p className="font-display text-lg font-semibold">Slideshow</p>
          <p className="num text-xs text-paper/60">
            {kindLabel(photo.kind)} · {index + 1}/{photos.length}
            {paused ? " · Paused" : ""}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={DARK_OUTLINE}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Play" : "Pause"}
          </button>
          <a
            href={photo.downloadPath}
            className={DARK_SOLID}
            referrerPolicy="no-referrer"
            rel="noopener noreferrer"
          >
            Download
          </a>
          <button type="button" className={DARK_TEXT} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
