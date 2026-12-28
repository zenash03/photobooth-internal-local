"use client";

import { useMemo, useState, type ReactNode } from "react";
import { buttonClass, cx } from "@/components/ui";
import type { GalleryView } from "@/lib/server/gallery/service";
import { GalleryLightbox } from "./GalleryLightbox";
import { GalleryPhotoImage } from "./GalleryPhotoImage";
import { GallerySlideshow } from "./GallerySlideshow";
import { downloadBlob, renderGalleryVideo } from "./galleryVideo";
import {
  pairPhotosBySequence,
  photosForFilter,
  type GalleryKindFilter,
} from "./pairPhotos";

function formatRemaining(expiresAtIso: string, now = Date.now()): string {
  const ms = Date.parse(expiresAtIso) - now;
  if (!Number.isFinite(ms) || ms <= 0) return "Expired";
  const hours = Math.floor(ms / (60 * 60 * 1000));
  const minutes = Math.floor((ms % (60 * 60 * 1000)) / (60 * 1000));
  if (hours >= 48) return `${Math.floor(hours / 24)} days left`;
  if (hours >= 1) return `${hours}h ${minutes}m left`;
  if (minutes >= 1) return `${minutes} min left`;
  return "Less than a minute left";
}

function formatSessionDate(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function kindLabel(kind: "ORIGINAL" | "FRAMED"): string {
  return kind === "FRAMED" ? "Framed" : "Original";
}

export function GuestGalleryExperience({ gallery }: { gallery: GalleryView }) {
  const pairs = useMemo(() => pairPhotosBySequence(gallery.photos), [gallery.photos]);
  const hasFramed = gallery.framedCount > 0;
  const hasOriginal = gallery.originalCount > 0;
  const defaultFilter: GalleryKindFilter = hasFramed ? "framed" : "original";

  const [filter, setFilter] = useState<GalleryKindFilter>(defaultFilter);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [slideshow, setSlideshow] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);

  const visible = useMemo(() => photosForFilter(pairs, filter), [pairs, filter]);
  const remaining = formatRemaining(gallery.expiresAt);
  const sessionDate = formatSessionDate(gallery.createdAt);
  const totalLabel = `${gallery.photos.length} photo${gallery.photos.length === 1 ? "" : "s"}`;

  const openAt = (photoId: string) => {
    const i = visible.findIndex((p) => p.photoId === photoId);
    if (i >= 0) setLightboxIndex(i);
  };

  const makeVideo = async () => {
    setVideoError(null);
    setVideoBusy(true);
    setVideoProgress(0);
    try {
      const source = photosForFilter(pairs, hasFramed ? "framed" : "original");
      const { blob, filename } = await renderGalleryVideo(source, setVideoProgress);
      downloadBlob(blob, filename);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : "Could not create the video");
    } finally {
      setVideoBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-8 sm:space-y-8">
      <header className="border border-ink bg-paper animate-[galleryRise_420ms_ease-out]">
        <div className="flex items-center justify-between gap-3 border-b border-ink px-4 py-2 sm:px-6">
          <span className="label text-ink">Your prints</span>
          <span className="label num text-brand-600">{remaining}</span>
        </div>
        <div className="grid gap-6 px-4 py-5 sm:px-6 sm:py-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="min-w-0">
            <h1 className="text-[1.875rem] leading-[1.1] text-ink sm:text-[2.5rem]">Your photos from the booth</h1>
            <p className="mt-3 font-mono text-[0.8125rem] text-muted">
              {totalLabel}
              {sessionDate ? ` · ${sessionDate}` : ""}
              {hasFramed && hasOriginal ? ` · ${gallery.framedCount} framed, ${gallery.originalCount} original` : ""}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap lg:justify-end">
            <a
              href={gallery.archivePath}
              className={buttonClass("primary", "min-h-11 px-5 sm:min-h-10")}
              referrerPolicy="no-referrer"
            >
              Download all (ZIP)
            </a>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button type="button" className={buttonClass("secondary", "min-h-11 sm:min-h-10")} onClick={() => setSlideshow(true)}>
                Slideshow
              </button>
              <button
                type="button"
                className={buttonClass("secondary", "min-h-11 sm:min-h-10")}
                disabled={videoBusy || visible.length === 0}
                onClick={() => void makeVideo()}
              >
                {videoBusy ? `Video ${Math.round(videoProgress * 100)}%` : "Make video"}
              </button>
            </div>
            {videoError ? <p className="text-xs text-bad lg:max-w-xs lg:text-right">{videoError}</p> : null}
          </div>
        </div>
      </header>

      {(hasFramed || hasOriginal) && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
          <div className="inline-flex self-start border border-ink" role="tablist" aria-label="Photo version">
            {hasFramed ? (
              <FilterChip active={filter === "framed"} onClick={() => setFilter("framed")}>
                Framed
              </FilterChip>
            ) : null}
            {hasOriginal ? (
              <FilterChip active={filter === "original"} onClick={() => setFilter("original")}>
                Originals
              </FilterChip>
            ) : null}
            {hasFramed && hasOriginal ? (
              <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>
                Both
              </FilterChip>
            ) : null}
          </div>
          <p className="text-xs text-muted">
            {filter === "all"
              ? "Showing framed and original versions of each capture."
              : filter === "framed"
                ? "Showing the framed print for each capture."
                : "Showing the original camera photo for each capture."}
          </p>
        </div>
      )}

      {visible.length > 0 ? (
        <section className="bg-ink text-paper" aria-labelledby="contact-sheet-title">
          <div className="film-edge" aria-hidden />
          <div className="flex items-baseline justify-between gap-3 px-3 pt-4 pb-3 sm:px-5">
            <h2 id="contact-sheet-title" className="font-mono text-[0.6875rem] font-medium tracking-[0.08em] text-paper/70 uppercase">
              Contact sheet
            </h2>
            <p className="font-mono text-[0.6875rem] tracking-[0.08em] text-paper/50 uppercase">
              {visible.length} {visible.length === 1 ? "frame" : "frames"} · tap to enlarge
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 px-3 pb-5 sm:grid-cols-3 sm:gap-x-4 sm:gap-y-6 sm:px-5 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((photo, i) => (
              <article
                key={photo.photoId}
                className="min-w-0 animate-[galleryRise_480ms_ease-out]"
                style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
              >
                <div className="border border-paper/25 bg-paper/5 p-1">
                  <GalleryPhotoImage
                    src={photo.viewUrl}
                    alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
                    className="aspect-[4/5]"
                    loading={i < 4 ? "eager" : "lazy"}
                    onClick={() => openAt(photo.photoId)}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between gap-2">
                  <p className="min-w-0 truncate font-mono text-[0.6875rem] tracking-[0.04em] text-paper/70">
                    <span className="text-paper">{frameNumber(photo.sequence, photo.kind)}</span> {kindLabel(photo.kind)}
                  </p>
                  <a
                    href={photo.downloadPath}
                    className="-my-1 shrink-0 px-1 py-2 font-mono text-[0.6875rem] font-medium tracking-[0.04em] text-paper uppercase underline decoration-paper/40 underline-offset-4 hover:text-brand-50 hover:decoration-paper"
                    referrerPolicy="no-referrer"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Save
                  </a>
                </div>
              </article>
            ))}
          </div>
          <div className="film-edge" aria-hidden />
        </section>
      ) : null}

      <p className="border-t border-line pt-4 text-xs leading-relaxed text-muted">
        This private link works until <span className="num text-ink">{new Date(gallery.expiresAt).toLocaleString()}</span>. Your
        photos are not publicly listed. Save the ones you want to keep before then.
      </p>

      {lightboxIndex != null ? (
        <GalleryLightbox
          photos={visible}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onIndexChange={setLightboxIndex}
        />
      ) : null}

      {slideshow ? (
        <GallerySlideshow photos={visible} startIndex={lightboxIndex ?? 0} onClose={() => setSlideshow(false)} />
      ) : null}
    </div>
  );
}

/** Lab-style frame number: sequence plus F (framed print) or A (original). */
function frameNumber(sequence: number, kind: "ORIGINAL" | "FRAMED"): string {
  return `${String(sequence).padStart(2, "0")}${kind === "FRAMED" ? "F" : "A"}`;
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cx(
        "min-h-10 border-r border-ink px-4 text-sm font-medium transition-colors last:border-r-0",
        active ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-cream-200",
      )}
    >
      {children}
    </button>
  );
}
