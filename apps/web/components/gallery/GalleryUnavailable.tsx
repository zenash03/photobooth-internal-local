import { Card } from "@/components/ui";

export function GalleryUnavailable({ message }: { message: string }) {
  return (
    <Card className="w-full text-center">
      <h1 className="font-display text-xl font-bold text-ink sm:text-2xl">Gallery unavailable</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">{message}</p>
      <p className="mt-6 text-xs text-muted">
        If you expected to see photos here, ask the booth operator for a new link.
      </p>
    </Card>
  );
}
