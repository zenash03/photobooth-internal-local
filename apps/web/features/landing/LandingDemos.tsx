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
import { BoothFontFaces, BoothPreview, PREVIEW_SCREENS, type PreviewScreen } from "@/features/booth-look/BoothPreview";
import { DesignPreview } from "@/features/designs/DesignPreview";
import { loadDesignerFonts } from "@/features/designs/fonts";

/**
 * Interactive pieces of the home page. They use the same booth preview and frame templates as the
 * product itself, so a visitor sees exactly what they will get. Nothing here talks to the server.
 */

const NO_ASSETS: Record<string, string> = {};
const DEMO_BRAND = "Your Studio";

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Hero: a booth screen that slowly changes look and screen, like a booth on a shop floor. */
const HERO_LOOKS = ["candy", "midnight", "ocean", "blush", "neon", "classic"];
const HERO_SCREENS: PreviewScreen[] = ["start", "frame", "countdown", "done"];

export function HeroBooth() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 2600);
    return () => window.clearInterval(id);
  }, []);
  const look = HERO_LOOKS[Math.floor(tick / HERO_SCREENS.length) % HERO_LOOKS.length]!;
  const doc = useMemo(() => presetTheme(look, DEMO_BRAND), [look]);
  const screen = HERO_SCREENS[tick % HERO_SCREENS.length]!;
  return (
    <>
      <BoothFontFaces />
      <div className="rounded-[22px] bg-ink p-2.5 shadow-[0_24px_60px_rgba(31,26,36,0.28)]">
        <BoothPreview doc={doc} screen={screen} assetUrls={NO_ASSETS} className="overflow-hidden rounded-[14px] transition-colors duration-700" />
      </div>
    </>
  );
}

/** "Make it yours": pick a look, type a title, flip through the screens. */
export function LookDemo() {
  const [preset, setPreset] = useState("candy");
  const [screen, setScreen] = useState<PreviewScreen>("start");
  const [title, setTitle] = useState("Senyum dulu, ya!");
  const [brand, setBrand] = useState("Rina & Budi");
  const doc: BoothThemeDoc = useMemo(() => {
    const d = presetTheme(preset, brand.trim() || DEMO_BRAND);
    return { ...d, copy: { ...d.copy, brandName: brand.trim() || DEMO_BRAND, attractTitle: title.trim() || undefined } };
  }, [preset, title, brand]);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold text-ink">1. Pick a look</p>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Booth look">
            {BOOTH_PRESETS.map((p) => {
              const on = p.id === preset;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid={`demo-preset-${p.id}`}
                  onClick={() => setPreset(p.id)}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition ${
                    on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/40"
                  }`}
                >
                  <span className="flex -space-x-1" aria-hidden>
                    {[p.base.background, p.base.primary, p.base.accent].map((c, i) => (
                      <span key={i} className="h-3.5 w-3.5 rounded-full border border-black/15 ring-2 ring-white" style={{ background: c }} />
                    ))}
                  </span>
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm font-semibold text-ink">2. Your name</span>
            <input
              value={brand}
              maxLength={40}
              onChange={(e) => setBrand(e.target.value)}
              data-testid="demo-brand"
              className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-ink outline-none focus:border-brand"
            />
          </label>
          <label className="block">
            <span className="text-sm font-semibold text-ink">3. Your words</span>
            <input
              value={title}
              maxLength={40}
              onChange={(e) => setTitle(e.target.value)}
              data-testid="demo-title"
              className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-ink outline-none focus:border-brand"
            />
          </label>
        </div>
        <ul className="space-y-2 text-sm text-muted">
          {[
            "Colours with a readability check, so guests can always read the screen",
            "13 free fonts, your logo and a start picture",
            "One look for every booth, or a different one for a wedding booth",
            "Booths switch between guests, never in the middle of a session",
          ].map((t) => (
            <li key={t} className="flex gap-2">
              <Check /> {t}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Booth screen">
          {PREVIEW_SCREENS.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={screen === s.id}
              data-testid={`demo-screen-${s.id}`}
              onClick={() => setScreen(s.id)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition ${screen === s.id ? "bg-brand text-white" : "bg-white text-muted ring-1 ring-line hover:text-ink"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="rounded-[22px] bg-ink p-2.5 shadow-[var(--shadow-lift)]">
          <BoothPreview doc={doc} screen={screen} assetUrls={NO_ASSETS} className="overflow-hidden rounded-[14px]" />
        </div>
        <p className="mt-3 text-center text-xs text-muted">This is the real booth preview from the website editor.</p>
      </div>
    </div>
  );
}

/** A filterable row of the built-in frame templates (photo strips). */
export function FrameShowcase() {
  const all = useMemo(() => builtInTemplates("strip").filter((t) => t.id !== "blank"), []);
  const [cat, setCat] = useState<TemplateCategory | "all">("all");
  const [, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadDesignerFonts().then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);
  const cats = TEMPLATE_CATEGORIES.filter((c) => all.some((t) => t.category === c.id));
  const shown = cat === "all" ? all : all.filter((t) => t.category === cat);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {[{ id: "all" as const, label: "All" }, ...cats].map((c) => (
          <button
            key={c.id}
            type="button"
            data-testid={`demo-cat-${c.id}`}
            aria-pressed={cat === c.id}
            onClick={() => setCat(c.id)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${cat === c.id ? "bg-white text-ink" : "bg-white/10 text-white/80 hover:bg-white/20"}`}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="-mx-5 mt-8 flex snap-x gap-5 overflow-x-auto px-5 pb-4" data-testid="demo-frames">
        {shown.map((t, i) => (
          <figure key={t.id} className="shrink-0 snap-start">
            <div
              className="rounded-md bg-white p-1.5 shadow-[0_14px_30px_rgba(0,0,0,0.35)] transition-transform duration-300 hover:-translate-y-1.5 hover:rotate-0"
              style={{ transform: `rotate(${(i % 3) - 1}deg)` }}
            >
              <DesignPreview doc={t.doc} assetUrls={NO_ASSETS} className="h-72 w-24 sm:h-80 sm:w-[106px]" />
            </div>
            <figcaption className="mt-3 text-center text-sm font-medium text-white/85">{t.label}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}

/** A small photo strip for the hero, from a real template. */
export function HeroStrip({ id, className }: { id: string; className?: string }) {
  const t = useMemo(() => builtInTemplates("strip").find((x) => x.id === id), [id]);
  const [, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadDesignerFonts().then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);
  if (!t) return null;
  return (
    <div className={`rounded-md bg-white p-1 shadow-[var(--shadow-lift)] ${className ?? ""}`}>
      <DesignPreview doc={t.doc} assetUrls={NO_ASSETS} className="h-48 w-16" />
    </div>
  );
}

function Check() {
  return (
    <svg viewBox="0 0 20 20" className="mt-0.5 h-4 w-4 shrink-0 text-ok" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 10.5l4 4 8-9" />
    </svg>
  );
}
