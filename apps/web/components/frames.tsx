import type { ReactNode } from "react";
import { Badge } from "@/components/ui";

export const framePreviewUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/preview.png?v=${f.version}`;
export const frameOverlayUrl = (f: { id: string; version: number }) => `/api/frames/${f.id}/overlay.png?v=${f.version}`;

/** One frame: its preview, name and badges, plus whatever actions the page adds. */
export function FrameCard({
  frame,
  photos,
  badges,
  children,
}: {
  frame: { id: string; name: string; version: number; format: string };
  photos: number;
  badges?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article className="flex gap-4 rounded-[var(--radius-card)] border border-line bg-white p-4 shadow-[var(--shadow-card)]">
      <div className="flex h-44 w-32 shrink-0 items-center justify-center rounded-md bg-cream-200 p-1.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
        <img src={framePreviewUrl(frame)} alt={`Preview of ${frame.name}`} loading="lazy" className="max-h-full max-w-full rounded-sm shadow-sm" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <h3 className="truncate font-display text-base font-semibold text-ink">{frame.name}</h3>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="blue">{frame.format === "POSTCARD" ? "Postcard" : "Strip"}</Badge>
          <Badge>
            {photos} photo{photos === 1 ? "" : "s"}
          </Badge>
          {badges}
        </div>
        {children}
      </div>
    </article>
  );
}
