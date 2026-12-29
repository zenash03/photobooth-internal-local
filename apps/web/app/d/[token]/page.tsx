import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { GalleryUnavailable } from "@/components/gallery/GalleryUnavailable";
import { GuestGallery } from "@/components/gallery/GuestGallery";
import { GALLERY_UNAVAILABLE_MESSAGE } from "@/lib/server/gallery/constants";
import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import { resolveGallery, type GalleryView } from "@/lib/server/gallery/service";

/** Token lookup + storage signing are request-time; cannot be an instant segment. */
export const instant = false;

export const metadata: Metadata = {
  title: "Your photos, MemoriAbadi",
  robots: { index: false, follow: false },
};

type PageProps = { params: Promise<{ token: string }> };

function GalleryChrome({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-cream">
      <header>
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <span className="font-display text-2xl leading-none font-semibold text-ink">MemoriAbadi</span>
          <p className="label">Private gallery</p>
        </div>
      </header>
      {children}
    </div>
  );
}

async function loadGallery(token: string): Promise<{ ok: true; gallery: GalleryView } | { ok: false }> {
  try {
    const gallery = await resolveGallery(token);
    return { ok: true, gallery };
  } catch (err) {
    if (!(err instanceof GalleryUnavailableError)) {
      console.error("[gallery] unexpected error resolving gallery");
    }
    return { ok: false };
  }
}

async function GalleryBody({ token }: { token: string }) {
  await connection();
  const result = await loadGallery(token);

  if (!result.ok) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 items-start px-4 py-12 sm:items-center sm:px-6 sm:py-16">
        <GalleryUnavailable message={GALLERY_UNAVAILABLE_MESSAGE} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
      <GuestGallery gallery={result.gallery} />
    </main>
  );
}

export default async function PublicGalleryPage({ params }: PageProps) {
  const { token: raw } = await params;
  const token = decodeURIComponent(raw);

  return (
    <GalleryChrome>
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
            <p className="label">Loading your photos…</p>
          </main>
        }
      >
        <GalleryBody token={token} />
      </Suspense>
    </GalleryChrome>
  );
}
