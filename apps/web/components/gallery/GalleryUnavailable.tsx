import { EmptyIllustration } from "@/components/ui";

export function GalleryUnavailable({ message }: { message: string }) {
  return (
    <section className="crop w-full border border-ink bg-paper">
      <div className="flex items-center justify-between gap-3 border-b border-ink px-5 py-2.5">
        <span className="label text-ink">Pick-up slip</span>
        <span className="label">No prints on file</span>
      </div>
      <div className="px-5 py-8 sm:px-8">
        <EmptyIllustration />
        <h1 className="mt-6 text-2xl leading-tight text-ink sm:text-[1.75rem]">Gallery unavailable</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{message}</p>
        <p className="mt-6 border-t border-dashed border-line-strong pt-4 text-sm leading-relaxed text-muted">
          Links stop working after a while. If you expected to see photos here, ask the booth operator for a new link.
        </p>
      </div>
    </section>
  );
}
