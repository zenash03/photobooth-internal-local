"use client";

import { useEffect, useId } from "react";
import { buttonClass, cx } from "@/components/ui";
import type { GalleryPhotoView } from "@/lib/server/gallery/service";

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
      className="fixed inset-0 z-50 flex flex-col bg-ink/92 backdrop-blur-sm animate-[galleryFade_180ms_ease-out]"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-cream sm:px-6">
        <div>
          <p id={titleId} className="font-display text-base font-semibold">
            {kindLabel(photo.kind)} · Photo {photo.sequence}
          </p>
          <p className="text-xs text-cream/70">
            {index + 1} of {photos.length}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={photo.downloadPath}
            className={buttonClass("secondary", "bg-cream text-ink hover:bg-white")}
            referrerPolicy="no-referrer"
            rel="noopener noreferrer"
          >
            Download
          </a>
          <button type="button" onClick={onClose} className={buttonClass("ghost", "text-cream hover:bg-white/10")}>
            Close
          </button>
        </div>
      </div>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-6 sm:px-10">
        <button
          type="button"
          aria-label="Previous photo"
          className={cx(
            "absolute left-2 z-10 hidden rounded-full bg-cream/15 px-3 py-2 text-cream backdrop-blur sm:block",
            "hover:bg-cream/25",
          )}
          onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
        >
          ‹
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={photo.viewUrl}
          alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
          className="max-h-full max-w-full object-contain shadow-[var(--shadow-lift)] animate-[galleryZoom_220ms_ease-out]"
          referrerPolicy="no-referrer"
          decoding="async"
        />
        <button
          type="button"
          aria-label="Next photo"
          className={cx(
            "absolute right-2 z-10 hidden rounded-full bg-cream/15 px-3 py-2 text-cream backdrop-blur sm:block",
            "hover:bg-cream/25",
          )}
          onClick={() => onIndexChange((index + 1) % photos.length)}
        >
          ›
        </button>
      </div>

      <div className="flex justify-center gap-3 pb-5 sm:hidden">
        <button
          type="button"
          className={buttonClass("secondary", "bg-cream/15 text-cream ring-cream/20")}
          onClick={() => onIndexChange((index - 1 + photos.length) % photos.length)}
        >
          Previous
        </button>
        <button
          type="button"
          className={buttonClass("secondary", "bg-cream/15 text-cream ring-cream/20")}
          onClick={() => onIndexChange((index + 1) % photos.length)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
