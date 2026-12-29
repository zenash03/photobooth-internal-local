"use client";

/* eslint-disable @next/next/no-img-element -- private picture route (logo, start picture); not optimisable */

import {
  BOOTH_COPY,
  BOOTH_CORNERS,
  BOOTH_FONTS,
  BOOTH_PRESETS,
  applyPreset,
  contrastProblems,
  deriveColors,
  fixContrast,
  type BoothColors,
  type BoothCopyKey,
  type BoothCorners,
  type BoothFontId,
  type BoothThemeDoc,
} from "@memori-abadi/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, cx, inputClass } from "@/components/ui";
import { uploadDesignAsset } from "@/features/designs/actions";
import { createLook, saveLook } from "./actions";
import { BoothFontFaces, BoothPreview, PREVIEW_SCREENS, type PreviewScreen } from "./BoothPreview";
import { lookAssetMap } from "./urls";

export type LookAsset = { id: string; name: string };
export type LookPhotobox = { id: string; name: string; location: string | null; boothThemeId: string | null };

const assetUrl = (id: string) => `/api/designs/assets/${id}`;
const btn = (kind: "primary" | "secondary" | "ghost" = "secondary") =>
  cx(
    "inline-flex min-h-9 items-center justify-center gap-1.5 px-3.5 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40",
    kind === "primary" && "bg-brand text-white hover:bg-brand-600",
    kind === "secondary" && "bg-paper text-ink ring-1 ring-ink ring-inset hover:bg-ink hover:text-paper",
    kind === "ghost" && "text-muted underline-offset-4 hover:text-ink hover:underline",
  );

// ---------------------------------------------------------------------------
// Building blocks (shared with the setup wizard)
// ---------------------------------------------------------------------------

export function Section({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line py-5 last:border-0">
      <h3 className="label font-sans text-ink">{title}</h3>
      {hint ? <p className="mt-0.5 text-xs text-muted">{hint}</p> : null}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function PresetGrid({ doc, onPick, compact }: { doc: BoothThemeDoc; onPick: (id: string) => void; compact?: boolean }) {
  return (
    <div className={cx("grid gap-3", compact ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3")}>
      {BOOTH_PRESETS.map((p) => {
        const look = applyPreset(doc, p.id);
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onPick(p.id)}
            data-testid={`preset-${p.id}`}
            className={cx("overflow-hidden bg-paper text-left ring-1 transition-shadow hover:ring-2 hover:ring-ink", doc.preset === p.id ? "ring-2 ring-ink" : "ring-line")}
          >
            <BoothPreview doc={look} screen="start" assetUrls={{}} className="pointer-events-none w-full" />
            <span className="block truncate border-t border-line bg-paper px-2 py-1.5 text-xs font-medium">{p.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const MAIN_COLORS: Array<{ key: keyof BoothColors; label: string }> = [
  { key: "background", label: "Background" },
  { key: "text", label: "Text" },
  { key: "primary", label: "Buttons" },
  { key: "accent", label: "Accent" },
];
const MORE_COLORS: Array<{ key: keyof BoothColors; label: string }> = [
  { key: "surface", label: "Cards" },
  { key: "textMuted", label: "Small text" },
  { key: "onPrimary", label: "Button text" },
  { key: "onAccent", label: "Text on accent" },
  { key: "border", label: "Lines" },
];

function Swatch({ label, value, onChange, testId }: { label: string; value: string; onChange: (v: string) => void; testId: string }) {
  return (
    <label className="flex items-center gap-2 bg-paper px-2 py-1.5 ring-1 ring-line-strong ring-inset">
      <span className="relative h-8 w-8 shrink-0 overflow-hidden ring-1 ring-ink/20" style={{ background: value }}>
        <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" data-testid={testId} />
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-medium">{label}</span>
        <span className="block num text-[11px] text-muted">{value}</span>
      </span>
    </label>
  );
}

export function ColorControls({ doc, onChange }: { doc: BoothThemeDoc; onChange: (colors: BoothColors) => void }) {
  const [more, setMore] = useState(false);
  const c = doc.colors;
  const problems = contrastProblems(c);
  const setMain = (key: keyof BoothColors, v: string) => {
    // The main colours drive the rest (cards, small text, button text), unless set by hand below.
    const base = { background: c.background, text: c.text, primary: c.primary, accent: c.accent, [key]: v };
    onChange(deriveColors(base as { background: string; text: string; primary: string; accent: string }));
  };
  return (
    <>
      <div className="grid grid-cols-2 gap-2">
        {MAIN_COLORS.map((m) => (
          <Swatch key={m.key} label={m.label} value={c[m.key]} onChange={(v) => setMain(m.key, v)} testId={`color-${m.key}`} />
        ))}
      </div>
      <button type="button" className="mt-2 text-xs font-medium text-accent-600 underline-offset-4 hover:underline" onClick={() => setMore((x) => !x)}>
        {more ? "Hide other colours" : "More colours"}
      </button>
      {more ? (
        <div className="mt-2 grid grid-cols-2 gap-2">
          {MORE_COLORS.map((m) => (
            <Swatch key={m.key} label={m.label} value={c[m.key]} onChange={(v) => onChange({ ...c, [m.key]: v })} testId={`color-${m.key}`} />
          ))}
        </div>
      ) : null}
      {problems.length ? (
        <div className="mt-3 border-l-2 border-warn bg-warn-50 p-3 text-xs text-warn-700" data-testid="contrast-warning">
          <ul className="list-disc space-y-0.5 pl-4">
            {problems.map((p) => (
              <li key={p.message}>{p.message}</li>
            ))}
          </ul>
          <button type="button" onClick={() => onChange(fixContrast(c))} className={cx(btn("secondary"), "mt-2 py-1.5 text-xs")} data-testid="fix-contrast">
            Fix contrast
          </button>
        </div>
      ) : (
        <p className="mt-3 text-xs text-ok">Contrast check passed: easy to read on the booth screen.</p>
      )}
    </>
  );
}

function FontSelect({ label, value, onChange, bodyOnly, testId }: { label: string; value: BoothFontId; onChange: (v: BoothFontId) => void; bodyOnly?: boolean; testId: string }) {
  const ids = (Object.keys(BOOTH_FONTS) as BoothFontId[]).filter((id) => !bodyOnly || BOOTH_FONTS[id].body);
  return (
    <div>
      <span className="label mb-1.5 block">{label}</span>
      <div className="grid grid-cols-2 gap-1.5" role="radiogroup" aria-label={label} data-testid={testId}>
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={value === id}
            onClick={() => onChange(id)}
            data-font={id}
            className={cx("truncate px-2.5 py-2 text-left text-[15px] ring-1 ring-inset", value === id ? "bg-cream ring-2 ring-ink" : "ring-line hover:bg-cream")}
            style={{ fontFamily: `'${BOOTH_FONTS[id].family}', ${BOOTH_FONTS[id].fallback}`, fontWeight: bodyOnly ? 400 : BOOTH_FONTS[id].display }}
          >
            {BOOTH_FONTS[id].label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function FontControls({ doc, onChange }: { doc: BoothThemeDoc; onChange: (fonts: BoothThemeDoc["fonts"]) => void }) {
  return (
    <div className="space-y-4">
      <FontSelect label="Headlines and buttons" value={doc.fonts.display} onChange={(display) => onChange({ ...doc.fonts, display })} testId="font-display" />
      <FontSelect label="Other text" value={doc.fonts.body} onChange={(body) => onChange({ ...doc.fonts, body })} bodyOnly testId="font-body" />
    </div>
  );
}

function CornerControls({ value, onChange }: { value: BoothCorners; onChange: (v: BoothCorners) => void }) {
  return (
    <div className="flex gap-2">
      {(Object.keys(BOOTH_CORNERS) as BoothCorners[]).map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          data-testid={`corners-${k}`}
          className={cx("flex flex-1 flex-col items-center gap-1.5 py-2.5 text-xs font-medium ring-1 ring-inset", value === k ? "bg-cream ring-2 ring-ink" : "ring-line hover:bg-cream")}
        >
          <span className="h-6 w-12 bg-ink/80" style={{ borderRadius: k === "square" ? 2 : k === "soft" ? 8 : 999 }} />
          {BOOTH_CORNERS[k]}
        </button>
      ))}
    </div>
  );
}

/** Upload a picture, or pick one uploaded before (shared with the frame designer's Uploads). */
export function PictureControl({
  slug,
  label,
  value,
  assets,
  onAssets,
  onChange,
  testId,
}: {
  slug: string;
  label: string;
  value: { assetId: string } | null;
  assets: LookAsset[];
  onAssets: (a: LookAsset[]) => void;
  onChange: (v: { assetId: string } | null) => void;
  testId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const [picking, setPicking] = useState(false);
  const upload = async (file: File) => {
    setState({ busy: true, error: null });
    const fd = new FormData();
    fd.set("file", file);
    const r = await uploadDesignAsset(slug, fd);
    if (!r.ok) return setState({ busy: false, error: r.error });
    onAssets([{ id: r.asset.id, name: r.asset.name }, ...assets]);
    onChange({ assetId: r.asset.id });
    setState({ busy: false, error: null });
  };
  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden bg-[repeating-conic-gradient(#ebe6da_0_25%,#fbfaf6_0_50%)] bg-[length:12px_12px] ring-1 ring-line-strong">
          {value ? <img src={assetUrl(value.assetId)} alt="" className="max-h-full max-w-full object-contain" /> : <span className="text-[11px] text-muted">None</span>}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={cx(btn("secondary"), "py-1.5 text-xs")} disabled={state.busy} onClick={() => input.current?.click()}>
            {state.busy ? "Uploading…" : `Upload ${label}`}
          </button>
          {assets.length ? (
            <button type="button" className={cx(btn("ghost"), "py-1.5 text-xs")} onClick={() => setPicking((x) => !x)}>
              Choose uploaded
            </button>
          ) : null}
          {value ? (
            <button type="button" className={cx(btn("ghost"), "py-1.5 text-xs text-bad")} onClick={() => onChange(null)}>
              Remove
            </button>
          ) : null}
        </div>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          data-testid={testId}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void upload(f);
          }}
        />
      </div>
      {state.error ? <p className="mt-1.5 text-xs text-bad">{state.error}</p> : null}
      {picking ? (
        <div className="mt-2 grid max-h-40 grid-cols-4 gap-1.5 overflow-y-auto p-1 ring-1 ring-line">
          {assets.map((a) => (
            <button
              key={a.id}
              type="button"
              title={a.name}
              onClick={() => {
                onChange({ assetId: a.id });
                setPicking(false);
              }}
              className="flex aspect-square items-center justify-center overflow-hidden bg-cream hover:ring-2 hover:ring-ink"
            >
              <img src={assetUrl(a.id)} alt={a.name} className="max-h-full max-w-full object-contain" loading="lazy" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function WordsControls({ doc, onChange, keys }: { doc: BoothThemeDoc; onChange: (copy: BoothThemeDoc["copy"]) => void; keys?: BoothCopyKey[] }) {
  const list = keys ?? (Object.keys(BOOTH_COPY) as BoothCopyKey[]);
  return (
    <div className="space-y-2.5">
      {list.map((k) => (
        <label key={k} className="block">
          <span className="label mb-1 block">{BOOTH_COPY[k].label}</span>
          <input
            value={doc.copy[k] ?? ""}
            placeholder={BOOTH_COPY[k].default}
            maxLength={BOOTH_COPY[k].max}
            onChange={(e) => onChange({ ...doc.copy, [k]: e.target.value })}
            className={cx(inputClass, "py-1.5")}
            data-testid={`copy-${k}`}
          />
        </label>
      ))}
    </div>
  );
}

export function PreviewPanel({ doc, assetUrls, screen, onScreen }: { doc: BoothThemeDoc; assetUrls: Record<string, string>; screen: PreviewScreen; onScreen: (s: PreviewScreen) => void }) {
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-y-2" role="tablist">
        <span className="label mr-3">Screen</span>
        {PREVIEW_SCREENS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={screen === s.id}
            onClick={() => onScreen(s.id)}
            data-testid={`screen-${s.id}`}
            className={cx("-mr-px px-3 py-1 text-xs font-medium ring-1 ring-inset", screen === s.id ? "z-10 bg-ink text-paper ring-ink" : "bg-paper ring-line-strong hover:bg-cream-200")}
          >
            {s.label}
          </button>
        ))}
      </div>
      {/* The booth's tablet: a plain bezel. Inside it is the business's own look, as the booth shows it. */}
      <div className="bg-ink p-3">
        <BoothPreview doc={doc} screen={screen} assetUrls={assetUrls} className="w-full" />
      </div>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {PREVIEW_SCREENS.map((s) => (
          <button key={s.id} type="button" onClick={() => onScreen(s.id)} className={cx("overflow-hidden ring-1", screen === s.id ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : "ring-line hover:ring-ink")}>
            <BoothPreview doc={doc} screen={s.id} assetUrls={assetUrls} className="pointer-events-none w-full" />
          </button>
        ))}
      </div>
      <p className="mt-3 text-[11px] text-muted">Preview of the booth screens. The booth gets the new look within about 5 minutes (or with Sync now).</p>
    </div>
  );
}

export const assetUrlMap = lookAssetMap;

// ---------------------------------------------------------------------------
// The editor
// ---------------------------------------------------------------------------

type Tab = "look" | "colors" | "fonts" | "pictures" | "words" | "photoboxes";
const TABS: Array<{ id: Tab; label: string }> = [
  { id: "look", label: "Ready-made" },
  { id: "colors", label: "Colours" },
  { id: "fonts", label: "Fonts & corners" },
  { id: "pictures", label: "Logo & picture" },
  { id: "words", label: "Words" },
  { id: "photoboxes", label: "Photoboxes" },
];

export function LookEditor(props: {
  slug: string;
  look: { id: string | null; name: string; doc: BoothThemeDoc; isDefault: boolean };
  photoboxes: LookPhotobox[];
  assets: LookAsset[];
}) {
  const router = useRouter();
  const [id, setId] = useState(props.look.id);
  const [name, setName] = useState(props.look.name);
  const [doc, setDoc] = useState(props.look.doc);
  const [assets, setAssets] = useState(props.assets);
  const [tab, setTab] = useState<Tab>(props.look.id ? "colors" : "look");
  const [screen, setScreen] = useState<PreviewScreen>("start");
  const [picked, setPicked] = useState(() => props.photoboxes.filter((p) => p.boothThemeId === props.look.id && props.look.id).map((p) => p.id));
  const [dirty, setDirty] = useState(!props.look.id);
  const [status, setStatus] = useState<{ busy: boolean; msg: string | null; error: boolean }>({ busy: false, msg: null, error: false });
  const blocking = contrastProblems(doc.colors).some((p) => p.blocking);

  const change = (next: BoothThemeDoc) => {
    setDoc(next);
    setDirty(true);
    setStatus((s) => ({ ...s, msg: null }));
  };

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const urls = useMemo(() => assetUrlMap(doc), [doc]);
  const base = `/t/${props.slug}/booth-look`;

  const save = async () => {
    setStatus({ busy: true, msg: null, error: false });
    if (!id) {
      const r = await createLook(props.slug, { name, document: doc });
      if (!r.ok) return setStatus({ busy: false, msg: r.error, error: true });
      setId(r.id);
      setDirty(false);
      setStatus({ busy: false, msg: "Saved.", error: false });
      // A soft replace: the editor keeps its state; the list shows the new look.
      router.replace(`${base}/${r.id}`);
      return;
    }
    const r = await saveLook(props.slug, id, { name, document: doc, photoboxIds: picked });
    if (!r.ok) return setStatus({ busy: false, msg: r.error, error: true });
    setDirty(false);
    setStatus({ busy: false, msg: "Saved. Booths pick it up within about 5 minutes.", error: false });
  };

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100vh-4rem)] flex-col sm:-mx-6 lg:-mx-10 lg:-my-9">
      <BoothFontFaces />
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-paper px-4 py-3 sm:px-6">
        <Link href={base} className="label hover:text-ink">
          ← Booth look
        </Link>
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value.slice(0, 60));
            setDirty(true);
          }}
          aria-label="Look name"
          className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full max-sm:border-l-0 max-sm:px-0 border-l border-line bg-transparent px-3 py-1 font-display text-lg ring-inset hover:ring-1 hover:ring-line-strong focus:ring-2 focus:ring-ink focus:outline-none"
          data-testid="look-name"
        />
        {props.look.isDefault ? <Badge tone="brand">Default look</Badge> : null}
        <span className={cx("num text-xs", status.error ? "text-bad" : "text-muted")} data-testid="look-status">
          {status.msg ?? (dirty ? "Unsaved changes" : "Saved")}
        </span>
        <button type="button" className={btn("primary")} onClick={save} disabled={status.busy || !name.trim() || blocking} data-testid="look-save" title={blocking ? "Fix the colours first" : undefined}>
          {status.busy ? "Saving…" : id ? "Save" : "Create look"}
        </button>
      </header>

      <div className="grid flex-1 lg:grid-cols-[minmax(340px,420px)_1fr]">
        <aside className="border-b border-line bg-paper lg:border-r lg:border-b-0">
          <nav className="flex flex-wrap border-b border-line" role="tablist">
            {TABS.filter((t) => t.id !== "photoboxes" || id).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                data-testid={`look-tab-${t.id}`}
                className={cx("shrink-0 border-r border-b border-line px-3 py-2 text-xs font-medium -mb-px", tab === t.id ? "bg-ink text-paper" : "text-muted hover:bg-cream hover:text-ink")}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div className="px-4 sm:px-5">
            {tab === "look" ? (
              <Section title="Start from a ready-made look" hint="Changes colours, fonts and corners. Your logo, picture and words stay.">
                <PresetGrid doc={doc} onPick={(p) => change(applyPreset(doc, p))} />
              </Section>
            ) : null}
            {tab === "colors" ? (
              <Section title="Colours" hint="Pick the four main colours; the rest follow. The website checks guests can read everything.">
                <ColorControls doc={doc} onChange={(colors) => change({ ...doc, colors })} />
              </Section>
            ) : null}
            {tab === "fonts" ? (
              <>
                <Section title="Fonts" hint="Free fonts (SIL Open Font License). The booth downloads them, so they also work offline.">
                  <FontControls doc={doc} onChange={(fonts) => change({ ...doc, fonts })} />
                </Section>
                <Section title="Corners" hint="Buttons, cards and frame tiles.">
                  <CornerControls value={doc.corners} onChange={(corners) => change({ ...doc, corners })} />
                </Section>
              </>
            ) : null}
            {tab === "pictures" ? (
              <>
                <Section title="Logo" hint="PNG with a transparent background looks best. Shown at the top of the screens.">
                  <PictureControl slug={props.slug} label="logo" value={doc.logo} assets={assets} onAssets={setAssets} onChange={(logo) => change({ ...doc, logo })} testId="upload-logo" />
                  <label className="mt-3 flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!doc.logo || doc.logoWithName} disabled={!doc.logo} onChange={(e) => change({ ...doc, logoWithName: e.target.checked })} data-testid="logo-with-name" />
                    Show the business name next to the logo
                  </label>
                </Section>
                <Section title="Start screen picture" hint="Fills the start screen behind the title. Landscape, at least 1920×1080. The words sit on top of it, so pick a calm picture about as light or dark as your background colour.">
                  <PictureControl slug={props.slug} label="picture" value={doc.background} assets={assets} onAssets={setAssets} onChange={(background) => change({ ...doc, background })} testId="upload-background" />
                </Section>
              </>
            ) : null}
            {tab === "words" ? (
              <Section title="Words on the screens" hint="Leave a box empty to keep the booth's own text.">
                <WordsControls doc={doc} onChange={(copy) => change({ ...doc, copy })} />
              </Section>
            ) : null}
            {tab === "photoboxes" && id ? (
              <Section
                title="Photoboxes"
                hint={props.look.isDefault ? "This is the default look: every photobox without its own look uses it. Tick a photobox to give it this look even if the default changes." : "Tick the photoboxes that show this look instead of the default."}
              >
                {props.photoboxes.length ? (
                  <div className="space-y-1.5">
                    {props.photoboxes.map((p) => {
                      const other = p.boothThemeId && p.boothThemeId !== id;
                      return (
                        <label key={p.id} className="flex items-center gap-2.5 border-b border-line px-1 py-2 first:border-t">
                          <input
                            type="checkbox"
                            checked={picked.includes(p.id)}
                            onChange={(e) => {
                              setPicked((list) => (e.target.checked ? [...list, p.id] : list.filter((x) => x !== p.id)));
                              setDirty(true);
                            }}
                            data-testid="look-photobox"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{p.name}</span>
                            <span className="block text-[11px] text-muted">
                              {picked.includes(p.id) ? "Uses this look" : other ? "Uses another look" : "Uses the default look"}
                              {p.location ? `, ${p.location}` : ""}
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-muted">No photoboxes yet. They appear here once a booth is activated with your license.</p>
                )}
              </Section>
            ) : null}
          </div>
        </aside>
        <main className="p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-4xl">
            <PreviewPanel doc={doc} assetUrls={urls} screen={screen} onScreen={setScreen} />
          </div>
        </main>
      </div>
    </div>
  );
}
