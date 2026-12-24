import { GALLERY_UNAVAILABLE_MESSAGE } from "./constants";

/** Public gallery denial — always the same customer-facing message. */
export class GalleryUnavailableError extends Error {
  constructor(message = GALLERY_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = "GalleryUnavailableError";
  }
}
