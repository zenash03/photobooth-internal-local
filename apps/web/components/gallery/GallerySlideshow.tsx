"use client";

import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui";
import type { GalleryPhotoView } from "@/lib/server/gallery/service";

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
    <div role="dialog" aria-modal="true" aria-label="Slideshow" className="fixed inset-0 z-50 bg-ink">
      <div className="absolute inset-0">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={photo.photoId}
          src={photo.viewUrl}
          alt=""
          className="h-full w-full object-contain animate-[galleryFade_500ms_ease-out]"
          referrerPolicy="no-referrer"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-ink/40" />
      </div>

      <div className="absolute inset-x-0 top-0 flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <div className="text-cream">
          <p className="font-display text-lg font-semibold">Your Memories</p>
          <p className="text-xs text-cream/70">
            {kindLabel(photo.kind)} · {index + 1}/{photos.length}
            {paused ? " · Paused" : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("secondary", "bg-cream/15 text-cream ring-cream/25")}
            onClick={() => setPaused((p) => !p)}
          >
            {paused ? "Play" : "Pause"}
          </button>
          <a
            href={photo.downloadPath}
            className={buttonClass("secondary", "bg-cream text-ink")}
            referrerPolicy="no-referrer"
            rel="noopener noreferrer"
          >
            Download
          </a>
          <button type="button" className={buttonClass("ghost", "text-cream hover:bg-white/10")} onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
