"use client";

import { useEffect, useId } from "react";
import { cx } from "@/components/ui";
import type { GalleryPhotoView } from "@/lib/server/gallery/service";

/** Buttons on the dark viewer: outline in paper, solid paper for the download. */
const DARK_BASE = "inline-flex min-h-10 items-center justify-center px-3.5 py-1.5 text-sm font-medium transition-colors";
const DARK_OUTLINE = `${DARK_BASE} text-paper ring-1 ring-inset ring-paper/40 hover:bg-paper hover:text-ink`;
const DARK_SOLID = `${DARK_BASE} bg-paper text-ink hover:bg-brand hover:text-paper`;
const DARK_TEXT = `${DARK_BASE} px-2 text-paper/75 underline-offset-4 hover:text-paper hover:underline`;

type Props = {
  photos: GalleryPhotoView[];
  index: number;
  onClose: () => void;
  onIndexChange: (index: number) => void;
};

function kindLabel(kind: "ORIGINAL" | "FRAMED"): string {
  return kind === "FRAMED" ? "Framed" : "Original";
}

export function GalleryLightbox({ photos, index, onClose, onIndexChange }: Props) {
  const titleId = useId();
  const photo = photos[index];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndexChange((index + 1) % photos.length);
      if (e.key === "ArrowLeft") onIndexChange((index - 1 + photos.length) % photos.length);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [index, onClose, onIndexChange, photos.length]);

  if (!photo) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex flex-col bg-ink animate-[galleryFade_180ms_ease-out]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-paper/20 px-4 py-3 text-paper sm:px-6">
        <div className="min-w-0">
          <p id={titleId} className="font-display text-base font-semibold">
            {kindLabel(photo.kind)} · Photo {photo.sequence}
          </p>
          <p className="num text-xs text-paper/60">
            {index + 1} of {photos.length}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={photo.downloadPath}
            className={DARK_SOLID}
            referrerPolicy="no-referrer"
            rel="noopener noreferrer"
          >
            Download
          </a>
          <button type="button" onClick={onClose} className={DARK_TEXT}>
            Close
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 py-4 sm:px-16 sm:py-6">
        <button
          type="button"
          aria-label="Previous photo"
          className={cx(
            "absolute left-3 z-10 hidden h-11 w-11 border border-paper/40 bg-ink text-2xl leading-none text-paper sm:block",
            "hover:border-paper hover:bg-paper hover:text-ink",
          )}
          onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
        >
          ‹
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.viewUrl}
          alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
          className="max-h-full max-w-full border-4 border-paper object-contain animate-[galleryZoom_220ms_ease-out]"
          referrerPolicy="no-referrer"
          decoding="async"
        />
        <button
          type="button"
          aria-label="Next photo"
          className={cx(
            "absolute right-3 z-10 hidden h-11 w-11 border border-paper/40 bg-ink text-2xl leading-none text-paper sm:block",
            "hover:border-paper hover:bg-paper hover:text-ink",
          )}
          onClick={() => onIndexChange((index + 1) % photos.length)}
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2 border-t border-paper/20 px-4 py-3 sm:hidden">
        <button
          type="button"
          className={`${DARK_OUTLINE} min-h-11`}
          onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
        >
          Previous
        </button>
        <button
          type="button"
          className={`${DARK_OUTLINE} min-h-11`}
          onClick={() => onIndexChange((index + 1) % photos.length)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
