"use client";

import {
  BOOTH_PRESETS,
  TEMPLATE_CATEGORIES,
  builtInTemplates,
  presetTheme,
  type BoothThemeDoc,
  type TemplateCategory,
} from "@memori-abadi/contracts";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cx, inputClass } from "@/components/ui";
import { BoothFontFaces, BoothPreview, PREVIEW_SCREENS, type PreviewScreen } from "@/features/booth-look/BoothPreview";
import { DesignPreview } from "@/features/designs/DesignPreview";
import { loadDesignerFonts } from "@/features/designs/fonts";
import type { LandingText } from "./content";

type DemoText = LandingText["demo"];

/**
 * Interactive pieces of the home page. They use the same booth preview and frame templates as the
 * product itself, so a visitor sees exactly what they will get. Nothing here talks to the server.
 */

const NO_ASSETS: Record<string, string> = {};

/** A preset with the page's language on the booth screens (the visitor's own words win). */
function demoTheme(look: string, t: DemoText, brand: string, title?: string): BoothThemeDoc {
  const d = presetTheme(look, brand);
  return { ...d, copy: { ...d.copy, ...t.booth, brandName: brand, ...(title ? { attractTitle: title } : {}) } };
}

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Re-render once the designer's fonts are in, so template text is drawn in the right face. */
function useDesignerFonts() {
  const [, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    void loadDesignerFonts().then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
}

/** A print on the counter: paper border, hairline, a frame number and a caption under it. */
export function Print({ no, caption, children, className }: { no: string; caption?: string; children: ReactNode; className?: string }) {
  return (
    <figure className={cx("min-w-0", className)}>
      <div className="border border-line-strong bg-paper p-1.5 sm:p-2">{children}</div>
      <figcaption className="mt-2 flex gap-2 text-xs leading-snug text-muted">
        <span className="num shrink-0 text-ink">{no}</span>
        {caption ? <span className="min-w-0">{caption}</span> : null}
      </figcaption>
    </figure>
  );
}

/** Hero: a booth screen that slowly changes look and screen, like a booth on a shop floor. */
const HERO_LOOKS = ["forest", "classic", "ocean", "mono", "lunar", "pastel"];
const HERO_SCREENS: PreviewScreen[] = ["start", "frame", "countdown", "done"];

export function HeroBooth({ t }: { t: DemoText }) {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (reducedMotion()) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 3200);
    return () => window.clearInterval(id);
  }, []);
  const look = HERO_LOOKS[Math.floor(tick / HERO_SCREENS.length) % HERO_LOOKS.length]!;
  const doc = useMemo(() => demoTheme(look, t, t.brandFallback), [look, t]);
  const screen = HERO_SCREENS[tick % HERO_SCREENS.length]!;
  return (
    <>
      <BoothFontFaces />
      <BoothPreview doc={doc} screen={screen} assetUrls={NO_ASSETS} className="overflow-hidden" />
    </>
  );
}

/** A small, still booth screen in a given look, for the contact sheet. */
export function BoothThumb({ look, screen, t }: { look: string; screen: PreviewScreen; t: DemoText }) {
  const doc = useMemo(() => demoTheme(look, t, t.brandFallback), [look, t]);
  return <BoothPreview doc={doc} screen={screen} assetUrls={NO_ASSETS} className="overflow-hidden" />;
}

/** A photo strip from a real template. */
export function StripPrint({ id, className = "h-full w-full" }: { id: string; className?: string }) {
  const t = useMemo(() => builtInTemplates("strip").find((x) => x.id === id), [id]);
  useDesignerFonts();
  if (!t) return null;
  return <DesignPreview doc={t.doc} assetUrls={NO_ASSETS} className={cx("block", className)} />;
}

/** "Make it yours": pick a look, type a title, flip through the screens. */
export function LookDemo({ t }: { t: DemoText }) {
  const [preset, setPreset] = useState("classic");
  const [screen, setScreen] = useState<PreviewScreen>("start");
  const [title, setTitle] = useState(t.defaultWords);
  const [brand, setBrand] = useState(t.defaultName);
  const doc = useMemo(() => demoTheme(preset, t, brand.trim() || t.brandFallback, title.trim()), [preset, title, brand, t]);
  const presetIndex = BOOTH_PRESETS.findIndex((p) => p.id === preset);
  const presetLabel = BOOTH_PRESETS[presetIndex]?.label ?? "";

  return (
    <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.35fr)]">
      <div className="min-w-0 space-y-7">
        <fieldset>
          <legend className="label mb-2 text-ink">
            A · {t.pickLook}
          </legend>
          <div className="grid grid-cols-2 border-t border-l border-line sm:grid-cols-4 lg:grid-cols-2" role="radiogroup" aria-label={t.pickLook}>
            {BOOTH_PRESETS.map((p, i) => {
              const on = p.id === preset;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  data-testid={`demo-preset-${p.id}`}
                  onClick={() => setPreset(p.id)}
                  className={cx(
                    "flex min-w-0 items-center gap-2 border-r border-b border-line px-2 py-2 text-left text-[0.8125rem] transition-colors",
                    on ? "bg-ink text-paper" : "bg-paper text-ink hover:bg-cream-200",
                  )}
                >
                  <span className={cx("num w-5 shrink-0 text-[0.6875rem]", on ? "text-paper/70" : "text-muted")}>{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex shrink-0" aria-hidden>
                    {[p.base.background, p.base.primary, p.base.accent].map((c, j) => (
                      <span key={j} className="h-3 w-2 border-y border-r border-black/20 first:border-l" style={{ background: c }} />
                    ))}
                  </span>
                  <span className="truncate">{p.label}</span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
          <label className="block">
            <span className="label mb-1.5 block text-ink">B · {t.yourName}</span>
            <input value={brand} maxLength={40} onChange={(e) => setBrand(e.target.value)} data-testid="demo-brand" className={inputClass} />
          </label>
          <label className="block">
            <span className="label mb-1.5 block text-ink">C · {t.yourWords}</span>
            <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} data-testid="demo-title" className={inputClass} />
          </label>
        </div>
        <ul className="divide-y divide-line border-y border-line text-sm text-muted">
          {t.points.map((p) => (
            <li key={p} className="flex gap-3 py-2">
              <span className="num shrink-0 text-ink" aria-hidden>
                —
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>

      <div className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="label">{t.screensLabel}</span>
          <div className="flex flex-wrap" role="tablist" aria-label={t.screensLabel}>
            {PREVIEW_SCREENS.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={screen === s.id}
                data-testid={`demo-screen-${s.id}`}
                onClick={() => setScreen(s.id)}
                className={cx(
                  "-ml-px border px-2.5 py-1 text-[0.8125rem] transition-colors first:ml-0",
                  screen === s.id ? "relative z-10 border-ink bg-ink text-paper" : "border-line-strong bg-paper text-ink hover:bg-cream-200",
                )}
              >
                <span className="num mr-1.5 text-[0.6875rem] opacity-60">{i + 1}</span>
                {t.screens[s.id]}
              </button>
            ))}
          </div>
        </div>
        <Print no={`L-${String(presetIndex + 1).padStart(2, "0")}`} caption={`${presetLabel} · ${t.screens[screen]}. ${t.note}`}>
          <BoothPreview doc={doc} screen={screen} assetUrls={NO_ASSETS} className="overflow-hidden" />
        </Print>
      </div>
    </div>
  );
}

/** The built-in frame templates (photo strips) as a strip of film, filterable by occasion. */
export function FrameShowcase({ t }: { t: DemoText }) {
  const all = useMemo(() => builtInTemplates("strip").filter((t) => t.id !== "blank"), []);
  const [cat, setCat] = useState<TemplateCategory | "all">("all");
  useDesignerFonts();
  const cats = TEMPLATE_CATEGORIES.filter((c) => all.some((t) => t.category === c.id));
  const shown = cat === "all" ? all : all.filter((t) => t.category === cat);
  return (
    <div>
      <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
        {[{ id: "all" as const, label: t.all }, ...cats].map((c) => {
          const on = cat === c.id;
          return (
            <button
              key={c.id}
              type="button"
              data-testid={`demo-cat-${c.id}`}
              aria-pressed={on}
              onClick={() => setCat(c.id)}
              className={cx("border-b py-0.5 transition-colors", on ? "border-brand text-ink" : "border-transparent text-muted hover:border-line-strong hover:text-ink")}
            >
              {c.id === "all" ? c.label : (t.categories[c.id] ?? c.label)}
            </button>
          );
        })}
      </div>
      <p className="label mt-4">
        <span className="num text-ink">{shown.length}</span> {t.shown}
      </p>

      <div className="mt-3 bg-ink">
        <div className="film-edge" aria-hidden />
        <div className="overflow-x-auto overscroll-x-contain" data-testid="demo-frames">
          <div className="flex w-max gap-5 px-5 py-4">
            {shown.map((tpl) => {
              const no = all.indexOf(tpl) + 1;
              return (
                <figure key={tpl.id} className="w-[92px] shrink-0 sm:w-[104px]">
                  <div className="bg-paper p-1">
                    <DesignPreview doc={tpl.doc} assetUrls={NO_ASSETS} className="block h-[252px] w-full sm:h-[285px]" />
                  </div>
                  <figcaption className="mt-2 font-mono text-[0.6875rem] leading-tight text-paper/60">
                    <span className="text-paper">F-{String(no).padStart(2, "0")}</span>
                    <span className="mt-0.5 block truncate">{tpl.label}</span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        </div>
        <div className="film-edge" aria-hidden />
      </div>
    </div>
  );
}
