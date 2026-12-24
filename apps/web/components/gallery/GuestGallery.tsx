import { Badge, Card, buttonClass } from "@/components/ui";
import type { GalleryView } from "@/lib/server/gallery/service";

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

function kindLabel(kind: "ORIGINAL" | "FRAMED"): string {
  return kind === "FRAMED" ? "Framed" : "Original";
}

export function GuestGallery({ gallery }: { gallery: GalleryView }) {
  const remaining = formatRemaining(gallery.expiresAt);
  const framed = gallery.photos.filter((p) => p.kind === "FRAMED");
  const originals = gallery.photos.filter((p) => p.kind === "ORIGINAL");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-brand-600">Your session photos</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink sm:text-3xl">Download &amp; keep</h1>
          <p className="mt-2 max-w-xl text-sm text-muted">
            {gallery.originalCount} original{gallery.originalCount === 1 ? "" : "s"}
            {gallery.framedCount > 0
              ? ` · ${gallery.framedCount} framed print${gallery.framedCount === 1 ? "" : "s"}`
              : ""}
          </p>
        </div>
        <Badge tone="brand">{remaining}</Badge>
      </div>

      {framed.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-ink">Framed</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {framed.map((photo) => (
              <PhotoCard key={photo.photoId} photo={photo} />
            ))}
          </div>
        </section>
      ) : null}

      {originals.length > 0 ? (
        <section className="space-y-4">
          <h2 className="font-display text-lg font-semibold text-ink">Originals</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {originals.map((photo) => (
              <PhotoCard key={photo.photoId} photo={photo} />
            ))}
          </div>
        </section>
      ) : null}

      <p className="text-center text-xs text-muted">
        This private link expires {new Date(gallery.expiresAt).toLocaleString()}. Photos are not publicly listed.
      </p>
    </div>
  );
}

function PhotoCard({
  photo,
}: {
  photo: GalleryView["photos"][number];
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="bg-cream-200">
        {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed S3 URLs; next/image not suitable */}
        <img
          src={photo.viewUrl}
          alt={`${kindLabel(photo.kind)} photo ${photo.sequence}`}
          className="aspect-[4/5] w-full object-contain"
          loading="lazy"
          referrerPolicy="no-referrer"
          decoding="async"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-semibold text-ink">
            {kindLabel(photo.kind)} #{photo.sequence}
          </p>
          <p className="text-xs text-muted">{Math.max(1, Math.round(photo.byteSize / 1024))} KB</p>
        </div>
        <a
          href={photo.downloadPath}
          className={buttonClass("secondary", "px-3 py-1.5 text-xs")}
          referrerPolicy="no-referrer"
          rel="noopener noreferrer"
        >
          Download
        </a>
      </div>
    </Card>
  );
}
