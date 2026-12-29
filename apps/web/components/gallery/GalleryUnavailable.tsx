import { Art } from "@/components/Art";

export function GalleryUnavailable({ message }: { message: string }) {
  return (
    <section className="w-full">
      <Art name="booth-off" className="-ml-4 h-auto w-44" />
      <h1 className="mt-5 text-4xl leading-tight text-ink sm:text-5xl">This gallery is closed</h1>
      <p className="mt-4 leading-relaxed text-ink">{message}</p>
      <p className="mt-3 text-sm leading-relaxed text-muted">
        Links stop working after a while. If you expected to see photos here, ask the booth operator for a new link.
      </p>
    </section>
  );
}
