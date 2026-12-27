"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Badge, buttonClass, cx } from "@/components/ui";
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
  const hero = visible[0] ?? null;
  const collage = visible.slice(1);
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
    <div className="space-y-10 pb-8">
      <header className="relative overflow-hidden rounded-[calc(var(--radius-card)+4px)] border border-line/80 bg-gradient-to-br from-white via-cream to-brand-50/40 px-5 py-8 shadow-[var(--shadow-card)] sm:px-8 sm:py-10">
        <div
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-brand/10 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-accent/10 blur-3xl"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div className="max-w-xl animate-[galleryRise_480ms_ease-out]">
            <p className="text-sm font-semibold tracking-wide text-brand-600">Your Memories</p>
            <h1 className="mt-2 font-display text-3xl font-bold text-ink sm:text-4xl">
              Every moment, captured forever.
            </h1>
            <p className="mt-3 text-sm text-muted sm:text-base">
              {totalLabel}
              {sessionDate ? ` · ${sessionDate}` : ""}
              {hasFramed && hasOriginal ? " · Framed prints & originals" : ""}
            </p>
          </div>
          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <Badge tone="brand">{remaining}</Badge>
            <div className="flex flex-wrap gap-2">
              <a href={gallery.archivePath} className={buttonClass("primary")} referrerPolicy="no-referrer">
                Download all
              </a>
              <button type="button" className={buttonClass("secondary")} onClick={() => setSlideshow(true)}>
                Slideshow
              </button>
              <button
                type="button"
                className={buttonClass("secondary")}
                disabled={videoBusy || visible.length === 0}
                onClick={() => void makeVideo()}
              >
                {videoBusy ? `Video ${Math.round(videoProgress * 100)}%` : "Make video"}
              </button>
            </div>
            {videoError ? <p className="max-w-xs text-right text-xs text-bad">{videoError}</p> : null}
          </div>
        </div>
      </header>

      {(hasFramed || hasOriginal) && (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Photo version">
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
          <p className="ml-1 text-xs text-muted">
            {filter === "all"
              ? "Showing framed and original versions of each capture."
              : filter === "framed"
                ? "Showing the framed print for each capture."
                : "Showing the original camera photo for each capture."}
          </p>
        </div>
      )}

      {hero ? (
        <section className="grid gap-4 lg:grid-cols-[1.4fr_1fr] lg:items-stretch">
          <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] animate-[galleryRise_560ms_ease-out]">
            <GalleryPhotoImage
              src={hero.viewUrl}
              alt={`${kindLabel(hero.kind)} photo ${hero.sequence}`}
              className="aspect-[4/5] sm:aspect-[5/6] lg:aspect-auto lg:min-h-[28rem]"
              loading="eager"
              onClick={() => openAt(hero.photoId)}
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {kindLabel(hero.kind)} · Photo {hero.sequence}
                </p>
                <p className="text-xs text-muted">Tap to view full screen</p>
              </div>
              <a
                href={hero.downloadPath}
                className={buttonClass("secondary", "px-3 py-1.5 text-xs")}
                referrerPolicy="no-referrer"
                rel="noopener noreferrer"
              >
                Download
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-1 lg:content-start">
            {collage.slice(0, 4).map((photo, i) => (
              <div
                key={photo.photoId}
                className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] animate-[galleryRise_640ms_ease-out]"
                style={{ animationDelay: `${i * 60}ms` }}
              >
                <GalleryPhotoImage
                  src={photo.viewUrl}
                  alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
                  className="aspect-[4/5]"
                  onClick={() => openAt(photo.photoId)}
                />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {visible.length > 0 ? (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-ink">Photo collage</h2>
            <p className="text-xs text-muted">{visible.length} in view</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {visible.map((photo, i) => (
              <article
                key={photo.photoId}
                className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-white shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-lift)] animate-[galleryRise_520ms_ease-out]"
                style={{ animationDelay: `${Math.min(i, 12) * 40}ms` }}
              >
                <GalleryPhotoImage
                  src={photo.viewUrl}
                  alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
                  className="aspect-[4/5]"
                  onClick={() => openAt(photo.photoId)}
                />
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink">
                      {kindLabel(photo.kind)} #{photo.sequence}
                    </p>
                  </div>
                  <a
                    href={photo.downloadPath}
                    className="shrink-0 text-xs font-semibold text-brand-600 hover:text-brand"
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
        </section>
      ) : null}

      <p className="text-center text-xs text-muted">
        This private link expires {new Date(gallery.expiresAt).toLocaleString()}. Photos are not publicly listed.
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
        "rounded-full px-3.5 py-1.5 text-xs font-semibold transition",
        active ? "bg-brand text-white shadow-sm" : "bg-white text-muted ring-1 ring-inset ring-line hover:bg-cream",
      )}
    >
      {children}
    </button>
  );
}
