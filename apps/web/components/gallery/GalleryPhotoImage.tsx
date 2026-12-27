"use client";

import { useState } from "react";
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

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cx(
        "group relative block w-full overflow-hidden bg-cream-200 text-left",
        onClick ? "cursor-zoom-in" : "cursor-default",
        className,
      )}
    >
      {state === "loading" ? (
        <span
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-cream-200 via-line/40 to-cream-200"
          aria-hidden
        />
      ) : null}
      {state === "error" ? (
        <span className="absolute inset-0 flex items-center justify-center px-4 text-center text-xs text-muted">
          Photo could not be loaded. Try refreshing the page.
        </span>
      ) : null}
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed / proxied URLs */}
      <img
        src={src}
        alt={alt}
        loading={loading}
        referrerPolicy="no-referrer"
        decoding="async"
        className={cx(
          "h-full w-full object-cover transition duration-500 ease-out group-hover:scale-[1.02]",
          state === "ready" ? "opacity-100" : "opacity-0",
        )}
        onLoad={() => setState("ready")}
        onError={() => setState("error")}
      />
    </button>
  );
}
