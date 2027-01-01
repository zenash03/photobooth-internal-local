"use client";

import { TEMPLATE_CATEGORIES, type TemplateCategory } from "@memori-abadi/contracts";
import { useRef, useState, type PointerEvent } from "react";
import { cx } from "@/components/ui";
import { DesignPreview } from "@/features/designs/DesignPreview";
import { FRAMES, useBooth, type Frame } from "./BoothContext";

const NO_ASSETS: Record<string, string> = {};
/** How each print hangs on the line: a small lean and a longer or shorter clip. */
const HANG = [
  { r: -2.2, y: 0 },
  { r: 1.1, y: 18 },
  { r: -0.6, y: 6 },
  { r: 2.4, y: 12 },
  { r: -1.5, y: 24 },
  { r: 0.5, y: 2 },
  { r: 1.8, y: 15 },
];

/** Every strip template, pegged to a drying line, with the visitor's own photos once there are some. */
export function FrameRack() {
  const b = useBooth();
  const t = b.T.frames;
  const [cat, setCat] = useState<TemplateCategory | "all">("all");
  const [open, setOpen] = useState<Frame | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);
  const cats = TEMPLATE_CATEGORIES.filter((c) => FRAMES.some((f) => f.category === c.id));
  const shown = cat === "all" ? FRAMES : FRAMES.filter((f) => f.category === cat);

  // A mouse can pull the line sideways; touch screens already scroll it.
  const down = (e: PointerEvent) => {
    if (e.pointerType === "mouse" && e.button === 0 && line.current) drag.current = { x: e.clientX, left: line.current.scrollLeft, moved: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || !line.current) return;
    if (!(e.buttons & 1)) return void (drag.current = null);
    if (Math.abs(e.clientX - d.x) > 5) d.moved = true;
    if (d.moved) line.current.scrollLeft = d.left - (e.clientX - d.x);
  };

  const show = (f: Frame) => {
    if (drag.current?.moved) return;
    setOpen(f);
    dialog.current?.showModal();
  };

  return (
    <>
      <div className="mx-auto w-full max-w-[1280px] px-5 lg:px-12">
        <div className="grid gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-end">
          <h2 className="max-w-[19ch] text-[clamp(2.25rem,5vw,4rem)] leading-[0.98] tracking-[-0.045em]">{b.own ? t.titleOwn : t.title}</h2>
          <p className="max-w-[50ch] text-[1.0625rem] leading-relaxed text-muted">{b.own ? t.bodyOwn : t.body}</p>
        </div>
        <div className="mt-7 flex flex-wrap gap-x-5 gap-y-1">
          {[{ id: "all" as const, label: t.all }, ...cats].map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`demo-cat-${c.id}`}
              aria-pressed={cat === c.id}
              onClick={() => {
                setCat(c.id);
                line.current?.scrollTo({ left: 0 });
              }}
              className={cx("min-h-9 border-b-2 text-[0.9375rem] transition-colors", cat === c.id ? "border-brand font-semibold text-brand-600" : "border-transparent hover:text-brand-600")}
            >
              {c.id === "all" ? c.label : (t.categories[c.id] ?? c.label)}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-8">
        <span aria-hidden className="absolute inset-x-0 top-[13px] h-0.5 bg-ink" />
        <div
          ref={line}
          onPointerDown={down}
          onPointerMove={move}
          className="relative cursor-grab overflow-x-auto overscroll-x-contain pb-12 active:cursor-grabbing"
          data-testid="demo-frames"
        >
          <ul className="mx-auto flex w-max items-start gap-7 px-5 sm:gap-9 lg:px-12">
            {shown.map((f, i) => {
              const h = HANG[i % HANG.length]!;
              return (
                <li key={f.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => show(f)}
                    draggable={false}
                    aria-label={t.open.replace("{frame}", f.label)}
                    data-testid={`rack-${f.id}`}
                    className="hang group relative block w-[118px] outline-offset-4 select-none sm:w-[148px]"
                    style={{ "--r": `${h.r}deg` } as React.CSSProperties}
                  >
                    <span aria-hidden className="mx-auto block w-px bg-ink/50" style={{ height: 14 + h.y }} />
                    <span aria-hidden className="relative z-10 mx-auto -mb-3 block h-7 w-2.5 rounded-sm border border-ink/40 bg-tape" />
                    <DesignPreview doc={f.doc} assetUrls={NO_ASSETS} photos={b.photos} className="pointer-events-none block h-auto w-full border border-line" />
                    <span className="mt-2 block text-sm text-muted group-hover:text-ink">{f.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <dialog
        ref={dialog}
        onClose={() => setOpen(null)}
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        aria-label={open?.label}
        className="m-auto max-h-none bg-transparent p-4 backdrop:bg-ink/85"
        data-testid="rack-dialog"
      >
        {open ? (
          <div className="flex flex-col items-center gap-5">
            <DesignPreview doc={open.doc} assetUrls={NO_ASSETS} photos={b.photos} className="block h-[min(72dvh,900px)] w-auto" />
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  b.setFrameId(open.id);
                  dialog.current?.close();
                  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
                  document.getElementById("booth")?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
                }}
                className="min-h-12 rounded-md bg-brand px-6 text-sm font-semibold text-white hover:bg-brand-600 focus-visible:outline-paper"
                data-testid="rack-use"
              >
                {t.use}
              </button>
              <button type="button" onClick={() => dialog.current?.close()} className="min-h-12 rounded-md bg-paper px-6 text-sm font-semibold text-ink focus-visible:outline-paper">
                {t.close}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
