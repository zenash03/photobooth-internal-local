import type { ReactNode } from "react";

/** Tokenized private galleries must never be cached by shared caches or CDNs. */
export default function GalleryLayout({ children }: { children: ReactNode }) {
  return children;
}
