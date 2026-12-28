"use client";

import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";

type Props = {
  src: string;
  alt: string;
  className?: string;
  /** Prefer same-origin mediaPath for canvas-safe loads; viewUrl is fine for <img>. */
  loading?: "lazy" | "eager";
  onClick?: () => void;
};

export function GalleryPhotoImage({ src, alt, className, loading = "lazy", onClick }: Props) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const imgRef = useRef<HTMLImageElement>(null);

  // The image can finish loading before hydration, when React misses onLoad: check once on mount.
  useEffect(() => {
    const img = imgRef.current;
    if (img?.complete) setState(img.naturalWidth > 0 ? "ready" : "error");
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        "relative block w-full overflow-hidden bg-[#24211d] text-left",
        onClick ? "cursor-zoom-in" : "cursor-default",
        className,
      )}
    >
      {state === "loading" ? (
        <span
          className="absolute inset-0 animate-pulse bg-paper/5"
          aria-hidden
        />
      ) : null}
      {state === "error" ? (
        <span className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-paper/60">
          Photo could not be loaded. Try refreshing the page.
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed / proxied URLs */}
      <img
        ref={imgRef}
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        decoding="async"
        className={cx(
          "h-full w-full object-cover transition-opacity duration-300 ease-out",
          state === "ready" ? "opacity-100" : "opacity-0",
        )}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
      />
    </button>
  );
}
