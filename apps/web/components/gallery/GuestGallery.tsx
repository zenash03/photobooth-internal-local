import type { GalleryView } from "@/lib/server/gallery/service";
import { GuestGalleryExperience } from "./GuestGalleryExperience";

/** Server entry — interactive experience is a client island. */
export function GuestGallery({ gallery }: { gallery: GalleryView }) {
  return <GuestGalleryExperience gallery={gallery} />;
}
