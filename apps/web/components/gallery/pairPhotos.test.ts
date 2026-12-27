import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GalleryPhotoView } from "@/lib/server/gallery/service";
import { pairPhotosBySequence, photosForFilter } from "./pairPhotos";

function photo(
  partial: Pick<GalleryPhotoView, "photoId" | "kind" | "sequence">,
): GalleryPhotoView {
  return {
    contentType: "image/jpeg",
    viewUrl: "https://example.test/v",
    downloadPath: "/api/d/t/photos/x",
    mediaPath: "/api/d/t/photos/x/media",
    byteSize: 10,
    ...partial,
  };
}

describe("pairPhotosBySequence", () => {
  it("pairs original and framed by sequence", () => {
    const pairs = pairPhotosBySequence([
      photo({ photoId: "o1", kind: "ORIGINAL", sequence: 1 }),
      photo({ photoId: "f1", kind: "FRAMED", sequence: 1 }),
      photo({ photoId: "o2", kind: "ORIGINAL", sequence: 2 }),
    ]);
    assert.equal(pairs.length, 2);
    assert.equal(pairs[0]!.framed?.photoId, "f1");
    assert.equal(pairs[0]!.original?.photoId, "o1");
    assert.equal(pairs[1]!.framed, null);

    const framed = photosForFilter(pairs, "framed");
    assert.deepEqual(
      framed.map((p) => p.photoId),
      ["f1", "o2"],
    );
    const both = photosForFilter(pairs, "all");
    assert.equal(both.length, 3);
  });
});
