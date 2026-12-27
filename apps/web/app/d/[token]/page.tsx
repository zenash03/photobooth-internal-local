import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { LogoMark } from "@/components/brand/Logo";
import { GalleryUnavailable } from "@/components/gallery/GalleryUnavailable";
import { GuestGallery } from "@/components/gallery/GuestGallery";
import { GALLERY_UNAVAILABLE_MESSAGE } from "@/lib/server/gallery/constants";
import { GalleryUnavailableError } from "@/lib/server/gallery/errors";
import { resolveGallery, type GalleryView } from "@/lib/server/gallery/service";

/** Token lookup + storage signing are request-time; cannot be an instant segment. */
export const instant = false;

export const metadata: Metadata = {
  title: "Your Memories · MemoriAbadi",
  robots: { index: false, follow: false },
};

type PageProps = { params: Promise<{ token: string }> };

function GalleryChrome({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col bg-[radial-gradient(1200px_600px_at_10%_-10%,#fdece5_0%,transparent_55%),radial-gradient(900px_500px_at_90%_0%,#e3f1f7_0%,transparent_50%),var(--color-cream)]">
      <header className="border-b border-line/60 bg-cream/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
          <span className="inline-flex items-center gap-2.5" aria-label="MemoriAbadi">
            <LogoMark />
            <span className="font-display text-lg leading-none font-bold text-ink">
              MemoriAbadi <span className="text-brand">Cloud</span>
            </span>
          </span>
          <p className="text-sm text-muted">Private gallery</p>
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
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-5 py-16">
        <GalleryUnavailable message={GALLERY_UNAVAILABLE_MESSAGE} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:py-10">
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
          <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-16">
            <p className="text-sm text-muted">Loading your photos…</p>
          </main>
        }
      >
        <GalleryBody token={token} />
      </Suspense>
    </GalleryChrome>
  );
}
