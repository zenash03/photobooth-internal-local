import type { GalleryPhotoView } from "@/lib/server/gallery/service";

export type CapturePair = {
  sequence: number;
  original: GalleryPhotoView | null;
  framed: GalleryPhotoView | null;
};

/** Group ORIGINAL/FRAMED by sequence so one capture is not shown as two unrelated shots. */
export function pairPhotosBySequence(photos: GalleryPhotoView[]): CapturePair[] {
  const map = new Map<number, CapturePair>();
  for (const photo of photos) {
    const row = map.get(photo.sequence) ?? {
      sequence: photo.sequence,
      original: null,
      framed: null,
    };
    if (photo.kind === "ORIGINAL") row.original = photo;
    else row.framed = photo;
    map.set(photo.sequence, row);
  }
  return [...map.values()].sort((a, b) => a.sequence - b.sequence);
}

export type GalleryKindFilter = "framed" | "original" | "all";

export function pickDisplayPhoto(
  pair: CapturePair,
  filter: GalleryKindFilter,
): GalleryPhotoView | null {
  if (filter === "framed") return pair.framed ?? pair.original;
  if (filter === "original") return pair.original ?? pair.framed;
  return pair.framed ?? pair.original;
}

export function photosForFilter(
  pairs: CapturePair[],
  filter: GalleryKindFilter,
): GalleryPhotoView[] {
  if (filter === "all") {
    const out: GalleryPhotoView[] = [];
    for (const pair of pairs) {
      if (pair.framed) out.push(pair.framed);
      if (pair.original) out.push(pair.original);
    }
    return out;
  }
  return pairs.map((p) => pickDisplayPhoto(p, filter)).filter((p): p is GalleryPhotoView => Boolean(p));
}
