import Image from "next/image";
import { cx } from "@/components/ui";

/** Cut-out artwork in public/art. Original drawings, transparent WebP; sizes are the files' own. */
const ART = {
  back: [1100, 1240],
  figure: [1100, 1240],
  "booth-on": [540, 640],
  "booth-low": [540, 640],
  "booth-off": [540, 640],
  sprig: [400, 400],
  postcard: [660, 480],
  step1: [480, 400],
  step2: [480, 400],
  step3: [480, 400],
  step4: [480, 400],
  step5: [480, 400],
  "edge-top": [1440, 60],
  "edge-bottom": [1440, 60],
} as const satisfies Record<string, readonly [number, number]>;

export type ArtName = keyof typeof ART;

export function Art({ name, alt = "", className, priority }: { name: ArtName; alt?: string; className?: string; priority?: boolean }) {
  const [width, height] = ART[name];
  return <Image src={`/art/${name}.webp`} alt={alt} width={width} height={height} className={className} unoptimized {...(priority ? { preload: true } : {})} />;
}

/** The torn paper edge above or below a slate band. */
export function TornEdge({ side, className }: { side: "top" | "bottom"; className?: string }) {
  return <Art name={side === "top" ? "edge-top" : "edge-bottom"} className={cx("block h-9 w-full sm:h-[60px]", side === "bottom" && "-mt-px -scale-y-100", className)} />;
}

export type BoothMood = "on" | "low" | "off";
const MOOD_ALT: Record<BoothMood, string> = {
  on: "Photobox with its screen lit and a photo strip coming out",
  low: "Photobox with only a torn scrap of paper in the slot",
  off: "Photobox asleep under a moon",
};

/** A photobox drawn in the state it is in. `trouble` pins a paper tag on it. */
export function BoothArt({ mood, trouble, className }: { mood: BoothMood; trouble?: boolean; className?: string }) {
  return (
    <span className={cx("relative block", className)}>
      <Art name={`booth-${mood}`} alt={MOOD_ALT[mood]} className="block h-auto w-full" />
      {trouble ? (
        <span aria-hidden className="absolute top-[22%] right-[12%] grid aspect-square w-[17%] rotate-12 place-items-center rounded-sm bg-brand font-display text-[length:clamp(0.75rem,1.6vw,1.375rem)] leading-none text-white">
          !
        </span>
      ) : null}
    </span>
  );
}
