"use client";

import {
  BOOTH_PRESETS,
  TEMPLATE_CATEGORIES,
  builtInTemplates,
  presetTheme,
  type BoothThemeDoc,
  type TemplateCategory,
} from "@memori-abadi/contracts";
import { useEffect, useMemo, useState } from "react";
import { cx } from "@/components/ui";
import { BoothFontFaces, BoothPreview } from "@/features/booth-look/BoothPreview";
import { DesignPreview } from "@/features/designs/DesignPreview";
import { loadDesignerFonts } from "@/features/designs/fonts";
import type { LandingText } from "./content";

/**
 * Interactive pieces of the home page. They use the same booth preview and frame templates as the
 * product itself, so a visitor sees exactly what they will get. Nothing here talks to the server.
 */

const NO_ASSETS: Record<string, string> = {};
const LOOKS = ["candy", "midnight", "lunar", "ocean", "emerald", "blush", "mono", "spooky"];

/** Slate band: pick a look and type your own words; the taped print is the real booth start screen. */
export function LookDemo({ T }: { T: LandingText }) {
  const t = T.look;
  const [look, setLook] = useState("candy");
  const [brand, setBrand] = useState(t.defaultName);
  const [title, setTitle] = useState(t.defaultWords);
  const doc = useMemo<BoothThemeDoc>(() => {
    const name = brand.trim() || T.brandFallback;
    const d = presetTheme(look, name);
    return { ...d, copy: { ...d.copy, ...T.booth, brandName: name, ...(title.trim() ? { attractTitle: title.trim() } : {}) } };
  }, [look, brand, title, T]);
  const field = "mt-1.5 block h-11 w-full rounded-md bg-paper px-3 text-[0.9375rem] text-ink focus-visible:outline-paper";

  return (
    <div className="grid items-center gap-x-12 gap-y-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BoothFontFaces />
      <div className="min-w-0">
        <h2 className="text-[clamp(2.375rem,4.6vw,4rem)] leading-[1.03] font-medium tracking-[-0.02em] italic">{t.title}</h2>
        <p className="mt-5 max-w-[42ch] text-[1.0625rem] leading-relaxed">{t.body}</p>
        <div className="mt-7 flex flex-wrap gap-2" role="group" aria-label={t.pickLook}>
          {LOOKS.map((id) => {
            const p = BOOTH_PRESETS.find((x) => x.id === id);
            if (!p) return null;
            const on = id === look;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                data-testid={`demo-preset-${id}`}
                onClick={() => setLook(id)}
                className={cx(
                  "min-h-11 rounded-md border border-paper px-4 text-sm font-semibold transition-colors focus-visible:outline-paper",
                  on ? "bg-paper text-ink" : "text-paper hover:bg-paper/15",
                )}
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="mt-6 grid max-w-lg gap-4 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            {t.yourName}
            <input value={brand} maxLength={40} onChange={(e) => setBrand(e.target.value)} data-testid="demo-brand" className={field} />
          </label>
          <label className="block text-sm font-medium">
            {t.yourWords}
            <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} data-testid="demo-title" className={field} />
          </label>
        </div>
      </div>
      <div className="relative min-w-0 rotate-[1.4deg] bg-paper p-3 pb-10 sm:p-4 sm:pb-14" data-testid="demo-print">
        <span aria-hidden className="tape -top-3 left-6 z-10 -rotate-6 sm:w-26" />
        <span aria-hidden className="tape -top-3 right-8 z-10 rotate-6 sm:w-24" />
        <BoothPreview doc={doc} screen="start" assetUrls={NO_ASSETS} className="overflow-hidden" />
      </div>
    </div>
  );
}

/** The built-in frame templates (photo strips), by occasion. */
export function FrameShowcase({ t }: { t: LandingText["frames"] }) {
  const all = useMemo(() => builtInTemplates("strip").filter((x) => x.id !== "blank"), []);
  const [cat, setCat] = useState<TemplateCategory | "all">("all");
  // Draw again once the designer's fonts are in, so template text is in the right face.
  const [, setFonts] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadDesignerFonts().then(() => alive && setFonts(true));
    return () => {
      alive = false;
    };
  }, []);
  const cats = TEMPLATE_CATEGORIES.filter((c) => all.some((x) => x.category === c.id));
  const shown = cat === "all" ? all : all.filter((x) => x.category === cat);
  return (
    <>
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-1">
        {[{ id: "all" as const, label: t.all }, ...cats].map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid={`demo-cat-${c.id}`}
            aria-pressed={cat === c.id}
            onClick={() => setCat(c.id)}
            className={cx(
              "min-h-9 border-b-2 text-[0.9375rem] transition-colors",
              cat === c.id ? "border-brand font-semibold text-brand-600" : "border-transparent text-ink hover:text-brand-600",
            )}
          >
            {c.id === "all" ? c.label : (t.categories[c.id] ?? c.label)}
          </button>
        ))}
      </div>
      <div className="mt-8 overflow-x-auto overscroll-x-contain pb-4" data-testid="demo-frames" tabIndex={0} role="region" aria-label={t.title}>
        <div className="flex w-max items-start gap-5 px-1 pt-2">
          {shown.map((tpl, i) => (
            <figure key={tpl.id} className={cx("w-[112px] shrink-0 sm:w-[128px]", i % 3 === 0 ? "-rotate-[0.8deg]" : i % 3 === 1 ? "translate-y-3 rotate-[0.6deg]" : "rotate-0")}>
              <div className="border border-line bg-paper p-1.5">
                <DesignPreview doc={tpl.doc} assetUrls={NO_ASSETS} className="block h-auto w-full" />
              </div>
              <figcaption className="mt-2 truncate text-[0.8125rem] text-muted">{tpl.label}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </>
  );
}
