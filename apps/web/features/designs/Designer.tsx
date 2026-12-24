"use client";

import {
  DESIGN_FONTS,
  FRAME_SIZES,
  MAX_DESIGN_ASSET_SIDE,
  MAX_FRAME_SLOTS,
  NO_FILTERS,
  defaultLayout,
  layoutsFor,
  sheetSize,
  slotArea,
  builtInTemplates,
  designColors,
  mirrorId,
  swapColor,
  templateTexts,
  TEMPLATE_CATEGORIES,
  withFreshIds,
  type TemplateCategory,
  type DesignDoc,
  type DesignElement,
  type DesignFilters,
  type DesignFontKey,
  type FrameFormatName,
  type FrameSlot,
} from "@memori-abadi/contracts";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cx, inputClass } from "@/components/ui";
import { deleteDesignAsset, deleteTemplate, saveAsTemplate, saveDesign, uploadDesignAsset, type SavedTemplate } from "./actions";
import { DesignPreview } from "./DesignPreview";
import { DesignCanvas, slotIndex, slotKey, type CanvasHandle, type Selection } from "./Canvas";
import { loadDesignerFonts } from "./fonts";
import { useHistory } from "./history";
import { ICONS, iconDataUrl } from "./icons";
import {
  applyLayout,
  centreElement,
  changeFormat,
  duplicateElement,
  elementLabel,
  makeIcon,
  makeImage,
  makeShape,
  makeText,
  mirrorLeftToRight,
  moveElement,
  removeElement,
  updateElement,
} from "./model";
import { UiIcon, type UiIconName } from "./ui-icons";

export type DesignAssetInfo = { id: string; name: string; width: number; height: number; mimeType: string };

export type DesignerProps = {
  /** Tenant slug, or null for Snap2Snap staff. */
  slug: string | null;
  designId: string | null;
  name: string;
  doc: DesignDoc;
  assets: DesignAssetInfo[];
  /** Staff pictures used by shared templates (not shown in Uploads). */
  sharedAssets: DesignAssetInfo[];
  /** Saved templates: this business's own and Snap2Snap's. */
  templates: SavedTemplate[];
  designsPath: string;
  framesPath: string;
  /** The frame made from this design before, if any ("Use as frame" then updates it). */
  frameId: string | null;
};

type Tab = "templates" | "layout" | "elements" | "text" | "uploads" | "background" | "layers";
const TABS: Array<{ id: Tab; label: string; icon: UiIconName }> = [
  { id: "templates", label: "Templates", icon: "templates" },
  { id: "layout", label: "Layout", icon: "layout" },
  { id: "elements", label: "Elements", icon: "elements" },
  { id: "text", label: "Text", icon: "text" },
  { id: "uploads", label: "Uploads", icon: "upload" },
  { id: "background", label: "Background", icon: "background" },
  { id: "layers", label: "Layers", icon: "layers" },
];

const SWATCHES = ["#ffffff", "#1f1a24", "#e4572e", "#ffd23f", "#2e86ab", "#2f9e6b", "#1d4d3a", "#f6efe9", "#c9a66b", "#f4a6c1", "#7b5ea7", "#c8323c"];
const FORMATS: FrameFormatName[] = ["strip", "strip-pair", "postcard"];
const FORMAT_LABEL: Record<FrameFormatName, string> = { strip: "Strip, cut", "strip-pair": "Two strips, cut", postcard: "Postcard, no cut" };
const AUTOSAVE_MS = 20_000;

const assetUrl = (id: string) => `/api/designs/assets/${id}`;

export default function Designer(props: DesignerProps) {
  const router = useRouter();
  const history = useHistory<DesignDoc>(props.doc);
  const doc = history.value;
  const [name, setName] = useState(props.name);
  const [designId, setDesignId] = useState(props.designId);
  const [tab, setTab] = useState<Tab>(props.designId ? "layout" : "templates");
  const [picked, setSelected] = useState<Selection>(null);
  const [assets, setAssets] = useState(props.assets);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(0.3);
  const [fontsReady, setFontsReady] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "saving" | "saved" | "error"; text: string }>({ kind: "idle", text: "" });
  const [savedRevision, setSavedRevision] = useState(history.revision);
  const [savedName, setSavedName] = useState(props.name);
  const [busy, setBusy] = useState<null | "download" | "publish">(null);
  const canvasRef = useRef<CanvasHandle>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const textBoxRef = useRef<HTMLTextAreaElement>(null);
  const savingRef = useRef(false);

  const dirty = history.revision !== savedRevision || name !== savedName;
  const [templates, setTemplates] = useState(props.templates);
  const assetUrls = useMemo(
    () => Object.fromEntries([...props.sharedAssets, ...assets].map((a) => [a.id, assetUrl(a.id)])),
    [assets, props.sharedAssets],
  );
  const sheet = sheetSize(doc.format);
  const scale = fit * zoom;
  // A selection whose element or photo box is gone (undo, delete) counts as nothing selected.
  const selectedEl = doc.elements.find((e) => e.id === picked) ?? null;
  const pickedSlot = slotIndex(picked);
  const selectedSlot = pickedSlot < doc.slots.length ? pickedSlot : -1;
  const selected: Selection = selectedEl || selectedSlot >= 0 ? picked : null;

  useEffect(() => {
    let live = true;
    void loadDesignerFonts().then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  // Fit the sheet in the work area.
  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const measure = () => {
      const pad = 64;
      setFit(Math.max(0.05, Math.min((el.clientWidth - pad) / sheet.width, (el.clientHeight - pad) / sheet.height)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet.width, sheet.height]);


  const setDoc = history.set;
  const patchElement = useCallback(
    (id: string, patch: Partial<DesignElement>, key?: string) => setDoc((d) => updateElement(d, id, patch), key),
    [setDoc],
  );
  const patchSlot = useCallback(
    (i: number, slot: FrameSlot, key?: string) => {
      setDoc((d) => {
        const area = slotArea(d.format);
        const width = Math.min(area.width, Math.max(60, Math.round(slot.width)));
        const height = Math.min(area.height, Math.max(60, Math.round(slot.height)));
        const clamped = {
          width,
          height,
          x: Math.min(area.width - width, Math.max(0, Math.round(slot.x))),
          y: Math.min(area.height - height, Math.max(0, Math.round(slot.y))),
        };
        return { ...d, layoutId: "custom", slots: d.slots.map((s, j) => (j === i ? clamped : s)) };
      }, key);
    },
    [setDoc],
  );
  const add = (el: DesignElement) => {
    setDoc((d) => ({ ...d, elements: [...d.elements, el] }));
    setSelected(el.id);
  };

  // ------------------------------------------------------------------ saving

  const save = useCallback(
    async (quiet = false): Promise<string | null> => {
      if (savingRef.current) return designId;
      savingRef.current = true;
      const revision = history.revision;
      const savingName = name;
      setStatus({ kind: "saving", text: quiet ? "Saving…" : "Saving draft…" });
      try {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error("The editor is still loading.");
        const png = await canvas.exportPng();
        const thumb = await canvas.thumbnail();
        const fd = new FormData();
        fd.set("name", savingName);
        fd.set("document", JSON.stringify(doc));
        fd.set("exportPng", new File([png], "design.png", { type: "image/png" }));
        fd.set("thumbnail", new File([thumb], "thumb.jpg", { type: "image/jpeg" }));
        const r = await saveDesign(props.slug, designId, fd);
        if (!r.ok) {
          setStatus({ kind: "error", text: r.error });
          return null;
        }
        if (!designId) {
          setDesignId(r.id);
          window.history.replaceState(null, "", `${props.designsPath}/${r.id}`);
        }
        setSavedRevision(revision);
        setSavedName(savingName);
        const time = new Date(r.savedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
        setStatus({ kind: "saved", text: r.warnings[0] ? `Saved ${time} · ${r.warnings[0]}` : `Saved ${time}` });
        return r.id;
      } catch (e) {
        setStatus({ kind: "error", text: e instanceof Error ? e.message : "Could not save." });
        return null;
      } finally {
        savingRef.current = false;
      }
    },
    [designId, doc, history.revision, name, props.designsPath, props.slug],
  );

  // Autosave a draft that already exists, a little after the last change.
  useEffect(() => {
    if (!designId || !dirty) return;
    const t = setTimeout(() => void save(true), AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [designId, dirty, save, history.revision, name]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const download = async () => {
    setBusy("download");
    try {
      const png = await canvasRef.current!.exportPng();
      const url = URL.createObjectURL(png);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name.trim() || "frame").replace(/[^\p{L}\p{N} _-]/gu, "").slice(0, 60) || "frame"}.png`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) {
      setStatus({ kind: "error", text: e instanceof Error ? e.message : "Could not make the PNG." });
    } finally {
      setBusy(null);
    }
  };

  const publish = async () => {
    setBusy("publish");
    const id = dirty || !designId ? await save() : designId;
    setBusy(null);
    if (!id) return;
    router.push(props.frameId ? `${props.framesPath}/${props.frameId}?design=${id}` : `${props.framesPath}/new?design=${id}`);
  };

  // ------------------------------------------------------------------ keyboard

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) history.redo();
        else history.undo();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        history.redo();
      } else if (mod && e.key.toLowerCase() === "d" && selectedEl) {
        e.preventDefault();
        const r = duplicateElement(doc, selectedEl.id);
        setDoc(r.doc);
        setSelected(r.id);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedEl && !selectedEl.locked) {
        e.preventDefault();
        setDoc((d) => removeElement(d, selectedEl.id));
        setSelected(null);
      } else if (e.key === "Escape") {
        setSelected(null);
      } else if (e.key.startsWith("Arrow") && (selectedEl || selectedSlot >= 0)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        if (selectedEl && !selectedEl.locked) patchElement(selectedEl.id, { x: selectedEl.x + dx, y: selectedEl.y + dy }, `nudge-${selectedEl.id}`);
        else if (selectedSlot >= 0) {
          const s = doc.slots[selectedSlot]!;
          patchSlot(selectedSlot, { ...s, x: s.x + dx, y: s.y + dy }, `nudge-slot-${selectedSlot}`);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [doc, history, patchElement, patchSlot, save, selectedEl, selectedSlot, setDoc]);

  const editText = (id: string) => {
    setSelected(id);
    requestAnimationFrame(() => {
      textBoxRef.current?.focus();
      textBoxRef.current?.select();
    });
  };

  // ------------------------------------------------------------------ render

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-cream-200 text-ink">
      {/* Top bar */}
      <header className="flex flex-wrap items-center gap-2 border-b border-line bg-white px-3 py-2">
        <a href={props.designsPath} className="flex items-center gap-1 rounded-full px-2 py-1.5 text-sm font-medium text-muted hover:bg-cream" title="Back to designs">
          <UiIcon name="back" />
          Designs
        </a>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 80))}
          aria-label="Design name"
          className="w-56 rounded-lg border-0 px-2 py-1.5 text-sm font-semibold ring-1 ring-transparent hover:ring-line focus:ring-2 focus:ring-brand focus:outline-none"
        />
        <span className="hidden text-xs text-muted sm:inline">
          {FORMAT_LABEL[doc.format]} · {sheet.width}×{sheet.height}
        </span>
        <div className="ml-2 flex items-center gap-1">
          <ToolButton icon="undo" label="Undo (Ctrl+Z)" disabled={!history.canUndo} onClick={history.undo} testId="undo" />
          <ToolButton icon="redo" label="Redo (Ctrl+Y)" disabled={!history.canRedo} onClick={history.redo} testId="redo" />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span
            data-testid="save-status"
            className={cx("max-w-[22rem] truncate text-xs", status.kind === "error" ? "text-bad" : "text-muted")}
            title={status.text}
          >
            {status.kind === "saving" || status.kind === "error"
              ? status.text
              : dirty
                ? "Unsaved changes"
                : status.kind === "saved"
                  ? status.text
                  : designId
                    ? "All changes saved"
                    : "Not saved yet"}
          </span>
          <button type="button" onClick={() => void save()} disabled={status.kind === "saving"} data-testid="save" className={btn("secondary")}>
            Save draft
          </button>
          <button type="button" onClick={() => void download()} disabled={busy !== null} data-testid="download" className={btn("secondary")}>
            <UiIcon name="download" />
            Download PNG
          </button>
          <button type="button" onClick={() => void publish()} disabled={busy !== null || status.kind === "saving"} data-testid="publish" className={btn("primary")}>
            {props.frameId ? "Update frame" : "Use as frame"}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Tab rail */}
        <nav className="flex w-[4.5rem] shrink-0 flex-col items-stretch gap-1 border-r border-line bg-white py-2">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cx(
                "mx-1 flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium",
                tab === t.id ? "bg-brand-50 text-brand-600" : "text-muted hover:bg-cream",
              )}
            >
              <UiIcon name={t.icon} className="h-5 w-5" />
              {t.label}
            </button>
          ))}
        </nav>

        {/* Tab panel */}
        <aside className="w-72 shrink-0 overflow-y-auto border-r border-line bg-white p-4">
          {tab === "templates" ? (
            <TemplatesPanel
              doc={doc}
              assetUrls={assetUrls}
              templates={templates}
              onPick={(picked) => {
                if (doc.elements.length && !window.confirm("Replace your design with this template? You can undo this.")) return;
                setDoc(withFreshIds(picked));
                setSelected(null);
              }}
              onText={(id, text) =>
                setDoc(
                  (d) => ({ ...d, elements: d.elements.map((e) => (e.type === "text" && (e.id === id || e.id === mirrorId(id)) ? { ...e, text } : e)) }),
                  `quick-${id}`,
                )
              }
              onColor={(i, from, to) => setDoc((d) => swapColor(d, from, to), `swap-${i}`)}
              onSaveTemplate={async (templateName) => {
                const canvas = canvasRef.current;
                if (!canvas) return "The editor is still loading.";
                const fd = new FormData();
                fd.set("name", templateName);
                fd.set("document", JSON.stringify(doc));
                fd.set("thumbnail", new File([await canvas.thumbnail()], "thumb.jpg", { type: "image/jpeg" }));
                const r = await saveAsTemplate(props.slug, fd);
                if (!r.ok) return r.error;
                setTemplates((list) => [r.template, ...list]);
                return null;
              }}
              onDeleteTemplate={async (id) => {
                if (!window.confirm("Delete this template? Designs made from it stay as they are.")) return;
                const r = await deleteTemplate(props.slug, id);
                if (r.ok) setTemplates((list) => list.filter((t) => t.id !== id));
              }}
              shared={props.slug === null}
            />
          ) : null}
          {tab === "layout" ? (
            <LayoutPanel
              doc={doc}
              onFormat={(f) => {
                setDoc((d) => changeFormat(d, f, defaultLayout(f)));
                setSelected(null);
              }}
              onLayout={(id) => setDoc((d) => applyLayout(d, id))}
              onAddSlot={() => {
                const area = slotArea(doc.format);
                const w = Math.round(area.width * 0.4);
                const h = Math.round(w * 0.75);
                setDoc((d) => ({ ...d, layoutId: "custom", slots: [...d.slots, { x: Math.round((area.width - w) / 2), y: Math.round((area.height - h) / 2), width: w, height: h }] }));
                setSelected(slotKey(doc.slots.length));
              }}
              onMirror={() => setDoc(mirrorLeftToRight)}
            />
          ) : null}
          {tab === "elements" ? <ElementsPanel onAdd={(make) => add(make(doc))} /> : null}
          {tab === "text" ? <TextPanel onAdd={(kind, font) => add({ ...makeText(doc, kind), ...(font ? { font } : {}) } as DesignElement)} /> : null}
          {tab === "uploads" ? (
            <UploadsPanel
              slug={props.slug}
              assets={assets}
              onUploaded={(a) => {
                setAssets((list) => [a, ...list]);
                add(makeImage(doc, a));
              }}
              onUse={(a) => add(makeImage(doc, a))}
              onBackground={(a) => setDoc((d) => ({ ...d, background: { ...d.background, image: { assetId: a.id, filters: NO_FILTERS } } }))}
              onDeleted={(id) => {
                setAssets((list) => list.filter((x) => x.id !== id));
                setDoc((d) => ({
                  ...d,
                  background: d.background.image?.assetId === id ? { ...d.background, image: null } : d.background,
                  elements: d.elements.filter((e) => !(e.type === "image" && e.assetId === id)),
                }));
              }}
            />
          ) : null}
          {tab === "background" ? (
            <BackgroundPanel
              doc={doc}
              assets={assets}
              onColor={(color) => setDoc((d) => ({ ...d, background: { ...d.background, color } }), "bg-color")}
              onImage={(assetId) =>
                setDoc((d) => ({ ...d, background: { ...d.background, image: assetId ? { assetId, filters: d.background.image?.filters ?? NO_FILTERS } : null } }))
              }
              onFilters={(filters, key) =>
                setDoc((d) => (d.background.image ? { ...d, background: { ...d.background, image: { ...d.background.image, filters } } } : d), key)
              }
              onGoUploads={() => setTab("uploads")}
            />
          ) : null}
          {tab === "layers" ? (
            <LayersPanel
              doc={doc}
              selected={selected}
              onSelect={setSelected}
              onPatch={(id, patch) => patchElement(id, patch)}
              onMove={(id, dir) => setDoc((d) => moveElement(d, id, dir))}
              onDelete={(id) => setDoc((d) => removeElement(d, id))}
            />
          ) : null}
        </aside>

        {/* Work area */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div ref={areaRef} className="relative flex-1 overflow-auto" data-testid="work-area">
            <div className="flex min-h-full min-w-full items-center justify-center p-8" style={{ width: "max-content", height: "max-content" }}>
              <div className="bg-white shadow-lg ring-1 ring-line" data-testid="sheet">
                {fontsReady ? (
                  <DesignCanvas
                    ref={canvasRef}
                    doc={doc}
                    assetUrls={assetUrls}
                    selected={selected}
                    onSelect={setSelected}
                    onElement={(id, patch) => patchElement(id, patch)}
                    onSlot={(i, s) => patchSlot(i, s)}
                    scale={scale}
                    onEditText={editText}
                  />
                ) : (
                  <div style={{ width: sheet.width * scale, height: sheet.height * scale }} className="grid place-items-center text-sm text-muted">
                    Loading…
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-white px-2 py-1 text-xs shadow ring-1 ring-line">
            <ToolButton icon="zoomOut" label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, +(z / 1.25).toFixed(2)))} />
            <span className="w-12 text-center tabular-nums">{Math.round(scale * 100)}%</span>
            <ToolButton icon="zoomIn" label="Zoom in" onClick={() => setZoom((z) => Math.min(6, +(z * 1.25).toFixed(2)))} />
            <ToolButton icon="fit" label="Fit to screen" onClick={() => setZoom(1)} />
          </div>
        </main>

        {/* Properties */}
        <aside className="w-72 shrink-0 overflow-y-auto border-l border-line bg-white p-4" data-testid="properties">
          {selectedEl ? (
            <ElementProperties
              key={selectedEl.id}
              el={selectedEl}
              textBoxRef={textBoxRef}
              onPatch={(patch, key) => patchElement(selectedEl.id, patch, key)}
              onDuplicate={() => {
                const r = duplicateElement(doc, selectedEl.id);
                setDoc(r.doc);
                setSelected(r.id);
              }}
              onDelete={() => {
                setDoc((d) => removeElement(d, selectedEl.id));
                setSelected(null);
              }}
              onMove={(dir) => setDoc((d) => moveElement(d, selectedEl.id, dir))}
              onCentre={(axis) => setDoc((d) => centreElement(d, selectedEl.id, axis))}
            />
          ) : selectedSlot >= 0 && doc.slots[selectedSlot] ? (
            <SlotProperties
              index={selectedSlot}
              slot={doc.slots[selectedSlot]!}
              count={doc.slots.length}
              pair={doc.format === "strip-pair"}
              onPatch={(s, key) => patchSlot(selectedSlot, s, key)}
              onDelete={() => {
                setDoc((d) => ({ ...d, layoutId: "custom", slots: d.slots.filter((_, j) => j !== selectedSlot) }));
                setSelected(null);
              }}
            />
          ) : (
            <NothingSelected doc={doc} />
          )}
        </aside>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------

const btn = (variant: "primary" | "secondary") =>
  cx(
    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variant === "primary" ? "bg-brand text-white hover:bg-brand-600" : "bg-white text-ink ring-1 ring-inset ring-line hover:bg-cream",
  );

function ToolButton(props: { icon: UiIconName; label: string; onClick: () => void; disabled?: boolean; active?: boolean; testId?: string }) {
  return (
    <button
      type="button"
      title={props.label}
      aria-label={props.label}
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
      data-testid={props.testId}
      className={cx(
        "grid h-8 w-8 place-items-center rounded-lg text-ink hover:bg-cream disabled:opacity-30 disabled:hover:bg-transparent",
        props.active && "bg-brand-50 text-brand-600",
      )}
    >
      <UiIcon name={props.icon} />
    </button>
  );
}

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Slider(props: { label: string; value: number; min: number; max: number; step?: number; onChange: (v: number) => void; unit?: string; testId?: string }) {
  return (
    <label className="mb-2 block">
      <span className="flex justify-between text-xs text-muted">
        <span>{props.label}</span>
        <span className="tabular-nums text-ink">
          {props.value}
          {props.unit ?? ""}
        </span>
      </span>
      <input
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => props.onChange(Number(e.target.value))}
        data-testid={props.testId}
        className="w-full accent-brand"
      />
    </label>
  );
}

function ColorPicker(props: { value: string | null; onChange: (v: string | null) => void; allowNone?: boolean; testId?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {props.allowNone ? (
        <button
          type="button"
          title="None"
          onClick={() => props.onChange(null)}
          className={cx("h-7 w-7 rounded-full bg-white ring-1 ring-line", props.value === null && "ring-2 ring-brand")}
          style={{ backgroundImage: "linear-gradient(135deg, transparent 45%, #c8323c 45%, #c8323c 55%, transparent 55%)" }}
        />
      ) : null}
      {SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          onClick={() => props.onChange(c)}
          className={cx("h-7 w-7 rounded-full ring-1 ring-line", props.value?.toLowerCase() === c && "ring-2 ring-brand ring-offset-1")}
          style={{ background: c }}
        />
      ))}
      <input
        type="color"
        value={props.value ?? "#000000"}
        onChange={(e) => props.onChange(e.target.value)}
        title="Any colour"
        data-testid={props.testId}
        className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
      />
    </div>
  );
}

function Toggle(props: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string; testId?: string }) {
  return (
    <label className="mb-2 flex cursor-pointer items-start gap-2 text-sm">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} data-testid={props.testId} className="mt-0.5 accent-brand" />
      <span>
        {props.label}
        {props.hint ? <span className="block text-xs text-muted">{props.hint}</span> : null}
      </span>
    </label>
  );
}

function Num(props: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number }) {
  return (
    <label className="block text-xs text-muted">
      {props.label}
      <input
        type="number"
        value={Math.round(props.value)}
        min={props.min}
        max={props.max}
        onChange={(e) => Number.isFinite(e.target.valueAsNumber) && props.onChange(e.target.valueAsNumber)}
        className={cx(inputClass, "mt-1 px-2 py-1.5 tabular-nums")}
      />
    </label>
  );
}

/** A tiny drawing of where the photos go. */
function SlotDiagram({ format, slots, color = "#ffffff", className = "h-24" }: { format: FrameFormatName; slots: FrameSlot[]; color?: string; className?: string }) {
  const { width, height } = sheetSize(format);
  const all = format === "strip-pair" ? [...slots, ...slots.map((s) => ({ ...s, x: s.x + 600 }))] : slots;
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className={cx("rounded ring-1 ring-line", className)} style={{ background: color }}>
      {all.map((s, i) => (
        <rect key={i} x={s.x} y={s.y} width={s.width} height={s.height} fill="#cfc6bc" />
      ))}
      {format === "strip-pair" ? <line x1={600} y1={0} x2={600} y2={height} stroke="#e4572e" strokeWidth={8} strokeDasharray="30 20" /> : null}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Left panels
// ---------------------------------------------------------------------------

function TemplatesPanel(props: {
  doc: DesignDoc;
  assetUrls: Record<string, string>;
  templates: SavedTemplate[];
  onPick: (doc: DesignDoc) => void;
  onText: (id: string, text: string) => void;
  onColor: (index: number, from: string, to: string) => void;
  onSaveTemplate: (name: string) => Promise<string | null>;
  onDeleteTemplate: (id: string) => void;
  /** Staff: saved templates go to every business. */
  shared: boolean;
}) {
  const { doc } = props;
  const [category, setCategory] = useState<"all" | "saved" | TemplateCategory>("all");
  const [q, setQ] = useState("");
  const builtIn = useMemo(() => builtInTemplates(doc.format, doc.layoutId, doc.slots), [doc.format, doc.layoutId, doc.slots]);
  const saved = props.templates.filter((t) => t.format === doc.format);
  const otherFormats = props.templates.length - saved.length;
  const needle = q.trim().toLowerCase();
  const catLabel = (id: string) => TEMPLATE_CATEGORIES.find((c) => c.id === id)?.label ?? id;
  const shownBuiltIn =
    category === "saved"
      ? []
      : builtIn.filter(
          (t) =>
            (category === "all" || t.category === category) &&
            (!needle || `${t.label} ${t.category} ${catLabel(t.category)}`.toLowerCase().includes(needle)),
        );
  const shownSaved =
    category === "all" || category === "saved" ? saved.filter((t) => !needle || t.name.toLowerCase().includes(needle)) : [];

  return (
    <>
      {doc.elements.length ? <QuickEdit doc={doc} onText={props.onText} onColor={props.onColor} /> : null}

      <Section title="Templates">
        <p className="mb-2 text-xs text-muted">
          Pick one, then change the words and colours above. Templates keep your collage ({doc.slots.length} photo{doc.slots.length === 1 ? "" : "s"}, change it in Layout).
        </p>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: wedding, natal, party…" className={cx(inputClass, "mb-2 py-2")} data-testid="template-search" />
        <div className="mb-3 flex flex-wrap gap-1.5">
          {[{ id: "all", label: "All" }, ...(props.templates.length ? [{ id: "saved", label: "Saved" }] : []), ...TEMPLATE_CATEGORIES].map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`template-cat-${c.id}`}
              onClick={() => setCategory(c.id as typeof category)}
              className={cx("rounded-full px-2.5 py-1 text-xs font-medium ring-1", category === c.id ? "bg-ink text-white ring-ink" : "ring-line hover:bg-cream")}
            >
              {c.label}
            </button>
          ))}
        </div>
        {shownSaved.length ? (
          <>
            <h4 className="mb-2 text-xs font-semibold text-muted">Saved templates</h4>
            <div className="mb-4 grid grid-cols-2 gap-3">
              {shownSaved.map((t) => (
                <div key={t.id} className="group relative">
                  <button type="button" onClick={() => props.onPick(t.doc)} data-testid="saved-template" className="block w-full text-left">
                    <div className="flex justify-center rounded-xl bg-cream p-2 ring-1 ring-line group-hover:ring-2 group-hover:ring-brand">
                      <DesignPreview doc={t.doc} assetUrls={props.assetUrls} className="h-36" />
                    </div>
                    <span className="mt-1 block truncate text-xs font-medium">{t.name}</span>
                    <span className="block text-[10px] text-muted">{t.mine ? (props.shared ? "Shared with all businesses" : "Yours") : "From Snap2Snap"}</span>
                  </button>
                  {t.mine ? (
                    <button
                      type="button"
                      title="Delete template"
                      onClick={() => props.onDeleteTemplate(t.id)}
                      className="absolute right-1 top-1 hidden rounded bg-white/90 p-1 text-bad shadow group-hover:block"
                    >
                      <UiIcon name="trash" className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          </>
        ) : null}
        {shownBuiltIn.length ? (
          <div className="grid grid-cols-2 gap-3">
            {shownBuiltIn.map((t) => (
              <button key={t.id} type="button" onClick={() => props.onPick(t.doc)} data-testid={`starter-${t.id}`} className="group text-left">
                <div className="flex justify-center rounded-xl bg-cream p-2 ring-1 ring-line group-hover:ring-2 group-hover:ring-brand">
                  <DesignPreview doc={t.doc} assetUrls={props.assetUrls} className="h-36" />
                </div>
                <span className="mt-1 block text-xs font-medium">{t.label}</span>
                <span className="block text-[10px] text-muted">{TEMPLATE_CATEGORIES.find((c) => c.id === t.category)?.label}</span>
              </button>
            ))}
          </div>
        ) : null}
        {!shownBuiltIn.length && !shownSaved.length ? <p className="text-xs text-muted">No template matches.</p> : null}
        {otherFormats > 0 ? (
          <p className="mt-3 text-[11px] text-muted">
            {otherFormats} saved template{otherFormats === 1 ? " is" : "s are"} for another print type (change it in Layout to see {otherFormats === 1 ? "it" : "them"}).
          </p>
        ) : null}
      </Section>

      <SaveTemplateForm onSave={props.onSaveTemplate} shared={props.shared} disabled={!doc.elements.length && doc.background.color === "#ffffff"} />
    </>
  );
}

/** The words and colours of the current design, so a template can be made yours in a few clicks. */
function QuickEdit(props: { doc: DesignDoc; onText: (id: string, text: string) => void; onColor: (index: number, from: string, to: string) => void }) {
  const texts = templateTexts(props.doc);
  const colors = designColors(props.doc);
  return (
    <section className="mb-5 rounded-xl bg-brand-50 p-3 ring-1 ring-brand/20" data-testid="quick-edit">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-600">Make it yours</h3>
      {texts.length ? (
        <div className="mb-3 space-y-2">
          {texts.map((t, i) => (
            <input
              key={t.id}
              value={t.text}
              onChange={(e) => props.onText(t.id, e.target.value.slice(0, 300))}
              aria-label={`Text ${i + 1}`}
              data-testid="quick-text"
              className={cx(inputClass, "py-1.5")}
            />
          ))}
        </div>
      ) : null}
      {colors.length ? (
        <>
          <h4 className="mb-1.5 text-xs text-muted">Colours (changes it everywhere)</h4>
          <div className="flex flex-wrap gap-2">
            {colors.map((c, i) => (
              <label key={`${i}-${c}`} className="relative h-8 w-8 cursor-pointer overflow-hidden rounded-full ring-1 ring-line" style={{ background: c }} title={i === 0 ? "Background" : c}>
                <input
                  type="color"
                  value={c}
                  onChange={(e) => props.onColor(i, c, e.target.value)}
                  data-testid="quick-color"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}

function SaveTemplateForm({ onSave, shared, disabled }: { onSave: (name: string) => Promise<string | null>; shared: boolean; disabled: boolean }) {
  const [name, setName] = useState("");
  const [state, setState] = useState<{ busy: boolean; msg: string | null; error: boolean }>({ busy: false, msg: null, error: false });
  return (
    <Section title="Save as template">
      <p className="mb-2 text-xs text-muted">
        {shared
          ? "Saves a copy of this design as a template for every business."
          : "Saves a copy of this design as a template for your business, to start new frames from it."}
      </p>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setState({ busy: true, msg: null, error: false });
          const error = await onSave(name.trim());
          setState({ busy: false, msg: error ?? "Template saved.", error: Boolean(error) });
          if (!error) setName("");
        }}
      >
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 60))}
          placeholder="Template name"
          className={cx(inputClass, "py-1.5")}
          data-testid="template-name"
        />
        <button type="submit" disabled={disabled || state.busy || !name.trim()} className={btn("secondary")} data-testid="save-template">
          Save
        </button>
      </form>
      {state.msg ? <p className={cx("mt-2 text-xs", state.error ? "text-bad" : "text-ok")}>{state.msg}</p> : null}
    </Section>
  );
}

function LayoutPanel(props: { doc: DesignDoc; onFormat: (f: FrameFormatName) => void; onLayout: (id: string) => void; onAddSlot: () => void; onMirror: () => void }) {
  const { doc } = props;
  return (
    <>
      <Section title="Print type">
        <div className="space-y-2">
          {FORMATS.map((f) => (
            <button
              key={f}
              type="button"
              data-testid={`format-${f}`}
              onClick={() => props.onFormat(f)}
              className={cx(
                "flex w-full items-center gap-3 rounded-xl p-2 text-left ring-1",
                doc.format === f ? "bg-brand-50 ring-2 ring-brand" : "ring-line hover:bg-cream",
              )}
            >
              <SlotDiagram format={f} slots={layoutsFor(f).find((l) => l.id === defaultLayout(f))!.slots} className="h-14" />
              <span>
                <span className="block text-sm font-semibold">{FORMAT_LABEL[f]}</span>
                <span className="block text-xs text-muted">{FRAME_SIZES[f].hint}</span>
              </span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Collage: how many photos">
        <div className="grid grid-cols-3 gap-2">
          {layoutsFor(doc.format).map((l) => (
            <button
              key={l.id}
              type="button"
              data-testid={`layout-${l.id}`}
              onClick={() => props.onLayout(l.id)}
              className={cx("flex flex-col items-center gap-1 rounded-xl p-1.5 ring-1", doc.layoutId === l.id ? "bg-brand-50 ring-2 ring-brand" : "ring-line hover:bg-cream")}
            >
              <SlotDiagram format={doc.format} slots={l.slots} className="h-16" />
              <span className="text-[11px] font-medium">{l.label}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">
          {doc.slots.length} photo box{doc.slots.length === 1 ? "" : "es"}
          {doc.layoutId === "custom" ? " (moved by hand)" : ""}. Drag a box on the frame to move or resize it.
        </p>
        <button type="button" onClick={props.onAddSlot} disabled={doc.slots.length >= MAX_FRAME_SLOTS} className={cx(btn("secondary"), "mt-2")} data-testid="add-slot">
          <UiIcon name="plus" />
          Add photo box
        </button>
      </Section>
      {doc.format === "strip-pair" ? (
        <Section title="Two strips">
          <p className="mb-2 text-xs text-muted">The right strip always gets the same photos. Its decoration can be different, or a copy of the left.</p>
          <button type="button" onClick={props.onMirror} className={btn("secondary")} data-testid="mirror">
            <UiIcon name="copy" />
            Copy left strip to right
          </button>
        </Section>
      ) : null}
    </>
  );
}

const SHAPE_BUTTONS: Array<{ id: string; label: string; make: (d: DesignDoc) => DesignElement; draw: ReactNode }> = [
  { id: "rect", label: "Square", make: (d) => makeShape(d, "rect"), draw: <rect x="4" y="4" width="32" height="32" /> },
  { id: "rounded", label: "Rounded", make: (d) => makeShape(d, "rect", 40), draw: <rect x="4" y="4" width="32" height="32" rx="9" /> },
  { id: "ellipse", label: "Circle", make: (d) => makeShape(d, "ellipse"), draw: <circle cx="20" cy="20" r="16" /> },
  { id: "triangle", label: "Triangle", make: (d) => makeShape(d, "triangle"), draw: <path d="M20 4 36 36H4z" /> },
  { id: "star", label: "Star", make: (d) => makeShape(d, "star"), draw: <path d="m20 3 4.9 10.6 11.6 1.3-8.6 7.9 2.4 11.4L20 28.4l-10.3 5.8 2.4-11.4-8.6-7.9 11.6-1.3z" /> },
  { id: "heart", label: "Heart", make: (d) => makeShape(d, "heart"), draw: <path d="M20 35C9 27 3 21 3 13a8 8 0 0 1 17-4 8 8 0 0 1 17 4c0 8-6 14-17 22z" /> },
  { id: "line", label: "Line", make: (d) => makeShape(d, "line"), draw: <rect x="2" y="18" width="36" height="4" rx="2" /> },
];

function ElementsPanel({ onAdd }: { onAdd: (make: (d: DesignDoc) => DesignElement) => void }) {
  const [q, setQ] = useState("");
  const found = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? ICONS.filter((i) => i.search.includes(s)) : ICONS;
  }, [q]);
  return (
    <>
      <Section title="Shapes">
        <div className="grid grid-cols-4 gap-2">
          {SHAPE_BUTTONS.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.label}
              data-testid={`shape-${s.id}`}
              onClick={() => onAdd(s.make)}
              className="grid aspect-square place-items-center rounded-xl bg-cream ring-1 ring-line hover:ring-brand"
            >
              <svg viewBox="0 0 40 40" className="h-8 w-8 fill-ink/80">
                {s.draw}
              </svg>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Icons & stickers">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: heart, christmas, party…" className={cx(inputClass, "mb-3 py-2")} data-testid="icon-search" />
        <div className="grid grid-cols-5 gap-1.5">
          {found.map((i) => (
            <button
              key={i.name}
              type="button"
              title={i.label}
              data-testid={`icon-${i.name}`}
              onClick={() => onAdd((d) => makeIcon(d, i.name))}
              className="grid aspect-square place-items-center rounded-lg hover:bg-cream"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- inline SVG data URL */}
              <img src={iconDataUrl(i.name, "#1f1a24", 2)} alt="" className="h-7 w-7" />
            </button>
          ))}
        </div>
        {found.length === 0 ? <p className="text-xs text-muted">No icon matches “{q}”. Upload your own picture in Uploads.</p> : null}
        <p className="mt-3 text-[11px] text-muted">Icons: Lucide (ISC licence).</p>
      </Section>
    </>
  );
}

function TextPanel({ onAdd }: { onAdd: (kind: "heading" | "subheading" | "body", font?: DesignFontKey) => void }) {
  return (
    <>
      <Section title="Add text">
        <div className="space-y-2">
          <button type="button" onClick={() => onAdd("heading")} data-testid="add-heading" className="w-full rounded-xl bg-cream px-3 py-3 text-left text-xl font-bold ring-1 ring-line hover:ring-brand">
            Add a heading
          </button>
          <button type="button" onClick={() => onAdd("subheading")} className="w-full rounded-xl bg-cream px-3 py-2.5 text-left text-base ring-1 ring-line hover:ring-brand">
            Add a subheading
          </button>
          <button type="button" onClick={() => onAdd("body")} className="w-full rounded-xl bg-cream px-3 py-2 text-left text-sm ring-1 ring-line hover:ring-brand">
            Add a little text
          </button>
        </div>
      </Section>
      <Section title="Font styles">
        <div className="space-y-2">
          {(Object.keys(DESIGN_FONTS) as DesignFontKey[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onAdd("subheading", k)}
              className="w-full rounded-xl px-3 py-2 text-left text-lg ring-1 ring-line hover:bg-cream"
              style={{ fontFamily: DESIGN_FONTS[k].family }}
            >
              {DESIGN_FONTS[k].label}
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

/** Scale a picture down in the browser if it's huge (keeps PNG/WebP transparency). */
async function shrinkIfHuge(file: File): Promise<File> {
  if (file.size < 3 * 1024 * 1024 && !/image\/(png|jpeg|webp)/.test(file.type)) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest <= MAX_DESIGN_ASSET_SIDE) {
    bitmap.close();
    return file;
  }
  const k = MAX_DESIGN_ASSET_SIDE / longest;
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * k);
  c.height = Math.round(bitmap.height * k);
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, 0.9));
  return blob ? new File([blob], file.name.replace(/\.\w+$/, type === "image/png" ? ".png" : ".jpg"), { type }) : file;
}

function UploadsPanel(props: {
  slug: string | null;
  assets: DesignAssetInfo[];
  onUploaded: (a: DesignAssetInfo) => void;
  onUse: (a: DesignAssetInfo) => void;
  onBackground: (a: DesignAssetInfo) => void;
  onDeleted: (id: string) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setUploading(true);
    try {
      for (const raw of Array.from(files)) {
        const fd = new FormData();
        fd.set("file", await shrinkIfHuge(raw));
        const r = await uploadDesignAsset(props.slug, fd);
        if (!r.ok) {
          setError(`${raw.name}: ${r.error}`);
          break;
        }
        props.onUploaded(r.asset);
      }
    } catch {
      setError("Upload failed. Check the connection and try again.");
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <>
      <Section title="Your pictures">
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={uploading}
          className={cx(btn("primary"), "w-full justify-center")}
          data-testid="upload-button"
        >
          <UiIcon name="imagePlus" />
          {uploading ? "Uploading…" : "Upload picture"}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          hidden
          onChange={(e) => void upload(e.target.files)}
          data-testid="upload-input"
        />
        <p className="mt-2 text-xs text-muted">PNG with no background, JPG or WebP, up to 10 MB. Saved for your business, so you can reuse them in every design.</p>
        {error ? <p className="mt-2 text-xs text-bad">{error}</p> : null}
      </Section>
      {props.assets.length === 0 ? (
        <p className="text-xs text-muted">No pictures yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {props.assets.map((a) => (
            <div key={a.id} className="group relative" data-testid="asset">
              <button
                type="button"
                onClick={() => props.onUse(a)}
                title={`Add ${a.name}`}
                className="block w-full overflow-hidden rounded-lg ring-1 ring-line hover:ring-2 hover:ring-brand"
                style={{ backgroundImage: "repeating-conic-gradient(#eee 0 25%, #fff 0 50%)", backgroundSize: "16px 16px" }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element -- private picture route */}
                <img src={assetUrl(a.id)} alt={a.name} className="aspect-square w-full object-contain" loading="lazy" />
              </button>
              <div className="absolute inset-x-1 bottom-1 hidden justify-between gap-1 group-hover:flex">
                <button type="button" onClick={() => props.onBackground(a)} className="rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium shadow">
                  Background
                </button>
                <button
                  type="button"
                  title="Delete picture"
                  onClick={async () => {
                    if (!window.confirm(`Delete ${a.name}? Designs that use it lose this picture.`)) return;
                    const r = await deleteDesignAsset(props.slug, a.id);
                    if (r.ok) props.onDeleted(a.id);
                  }}
                  className="rounded bg-white/90 px-1 py-0.5 text-bad shadow"
                >
                  <UiIcon name="trash" className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function FilterSliders({ value, onChange }: { value: DesignFilters; onChange: (f: DesignFilters, key: string) => void }) {
  const set = (patch: Partial<DesignFilters>, key: string) => onChange({ ...value, ...patch }, key);
  return (
    <>
      <Slider label="Brightness" value={value.brightness} min={-100} max={100} onChange={(v) => set({ brightness: v }, "f-b")} testId="filter-brightness" />
      <Slider label="Contrast" value={value.contrast} min={-100} max={100} onChange={(v) => set({ contrast: v }, "f-c")} />
      <Slider label="Saturation" value={value.saturation} min={-100} max={100} onChange={(v) => set({ saturation: v }, "f-s")} testId="filter-saturation" />
      <Slider label="Blur" value={value.blur} min={0} max={40} onChange={(v) => set({ blur: v }, "f-blur")} />
      <Toggle label="Black & white" checked={value.grayscale} onChange={(v) => set({ grayscale: v }, "f-g")} />
      <button type="button" onClick={() => onChange(NO_FILTERS, "f-reset")} className="text-xs font-medium text-accent-600 hover:underline">
        Reset adjustments
      </button>
    </>
  );
}

function BackgroundPanel(props: {
  doc: DesignDoc;
  assets: DesignAssetInfo[];
  onColor: (c: string) => void;
  onImage: (assetId: string | null) => void;
  onFilters: (f: DesignFilters, key: string) => void;
  onGoUploads: () => void;
}) {
  const bg = props.doc.background;
  return (
    <>
      <Section title="Background colour">
        <ColorPicker value={bg.color} onChange={(c) => c && props.onColor(c)} testId="bg-color" />
      </Section>
      <Section title="Background picture">
        {bg.image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- private picture route */}
            <img src={assetUrl(bg.image.assetId)} alt="" className="mb-2 h-28 w-full rounded-lg object-cover ring-1 ring-line" />
            <button type="button" onClick={() => props.onImage(null)} className="mb-4 text-xs font-medium text-bad hover:underline">
              Remove background picture
            </button>
            <h4 className="mb-2 text-xs font-semibold text-muted">Adjust</h4>
            <FilterSliders value={bg.image.filters} onChange={props.onFilters} />
          </>
        ) : props.assets.length ? (
          <div className="grid grid-cols-3 gap-1.5">
            {props.assets.map((a) => (
              <button key={a.id} type="button" onClick={() => props.onImage(a.id)} className="overflow-hidden rounded ring-1 ring-line hover:ring-2 hover:ring-brand">
                {/* eslint-disable-next-line @next/next/no-img-element -- private picture route */}
                <img src={assetUrl(a.id)} alt={a.name} className="aspect-square w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">
            Upload a picture first in{" "}
            <button type="button" onClick={props.onGoUploads} className="font-medium text-accent-600 hover:underline">
              Uploads
            </button>
            .
          </p>
        )}
        <p className="mt-2 text-xs text-muted">The picture fills the whole sheet; the photo boxes are cut out of it.</p>
      </Section>
    </>
  );
}

function LayersPanel(props: {
  doc: DesignDoc;
  selected: Selection;
  onSelect: (s: Selection) => void;
  onPatch: (id: string, patch: Partial<DesignElement>) => void;
  onMove: (id: string, dir: 1 | -1) => void;
  onDelete: (id: string) => void;
}) {
  const top = [...props.doc.elements].reverse();
  const over = top.filter((e) => !e.behindPhotos);
  const under = top.filter((e) => e.behindPhotos);
  const row = (e: DesignElement) => (
    <li
      key={e.id}
      data-testid="layer-row"
      className={cx("flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm", props.selected === e.id ? "bg-brand-50" : "hover:bg-cream")}
    >
      <button type="button" onClick={() => props.onSelect(e.id)} className={cx("min-w-0 flex-1 truncate text-left", e.hidden && "text-muted line-through")}>
        {elementLabel(e)}
      </button>
      <ToolButton icon="up" label="Bring forward" onClick={() => props.onMove(e.id, 1)} />
      <ToolButton icon="down" label="Send backward" onClick={() => props.onMove(e.id, -1)} />
      <ToolButton icon={e.hidden ? "eyeOff" : "eye"} label={e.hidden ? "Show" : "Hide"} onClick={() => props.onPatch(e.id, { hidden: !e.hidden })} />
      <ToolButton icon={e.locked ? "lock" : "unlock"} label={e.locked ? "Unlock" : "Lock"} onClick={() => props.onPatch(e.id, { locked: !e.locked })} active={e.locked} />
      <ToolButton icon="trash" label="Delete" onClick={() => props.onDelete(e.id)} />
    </li>
  );
  return (
    <>
      <Section title="Layers (top first)">
        {props.doc.elements.length === 0 ? <p className="text-xs text-muted">Nothing added yet.</p> : null}
        <ul className="space-y-0.5">{over.map(row)}</ul>
        <div className="my-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-accent-600">
          <span className="h-px flex-1 bg-accent/40" />
          Guest photos ({props.doc.slots.length})
          <span className="h-px flex-1 bg-accent/40" />
        </div>
        <ul className="space-y-0.5">{under.map(row)}</ul>
        <div className="mt-1 rounded-lg px-2 py-1.5 text-sm text-muted">Background</div>
      </Section>
      <p className="text-xs text-muted">Things above “Guest photos” can cover the photos (stickers on a corner). Things below only show around them, like a border.</p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Right panel
// ---------------------------------------------------------------------------

function ElementProperties({
  textBoxRef,
  ...props
}: {
  el: DesignElement;
  textBoxRef: React.RefObject<HTMLTextAreaElement | null>;
  onPatch: (patch: Partial<DesignElement>, key?: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (dir: 1 | -1) => void;
  onCentre: (axis: "x" | "y") => void;
}) {
  const { el, onPatch } = props;
  const key = (k: string) => `${el.id}-${k}`;
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">{elementLabel(el)}</h2>
        <div className="flex">
          <ToolButton icon="copy" label="Duplicate (Ctrl+D)" onClick={props.onDuplicate} testId="duplicate" />
          <ToolButton icon="trash" label="Delete (Del)" onClick={props.onDelete} testId="delete" />
        </div>
      </div>

      {el.type === "text" ? (
        <Section title="Text">
          <textarea
            ref={textBoxRef}
            value={el.text}
            onChange={(e) => onPatch({ text: e.target.value.slice(0, 300) }, key("text"))}
            rows={3}
            className={cx(inputClass, "mb-3 resize-y")}
            data-testid="text-input"
          />
          <select
            value={el.font}
            onChange={(e) => onPatch({ font: e.target.value as DesignFontKey })}
            className={cx(inputClass, "mb-3 py-2")}
            data-testid="font-select"
          >
            {(Object.keys(DESIGN_FONTS) as DesignFontKey[]).map((k) => (
              <option key={k} value={k}>
                {DESIGN_FONTS[k].label}
              </option>
            ))}
          </select>
          <Slider label="Size" value={el.fontSize} min={8} max={400} onChange={(v) => onPatch({ fontSize: v }, key("size"))} unit=" px" testId="font-size" />
          <div className="mb-3 flex items-center gap-1">
            <ToolButton icon="bold" label="Bold" active={el.bold} onClick={() => onPatch({ bold: !el.bold })} />
            <ToolButton icon="italic" label="Italic" active={el.italic} onClick={() => onPatch({ italic: !el.italic })} />
            <span className="mx-1 h-5 w-px bg-line" />
            <ToolButton icon="alignLeft" label="Align left" active={el.align === "left"} onClick={() => onPatch({ align: "left" })} />
            <ToolButton icon="alignCenter" label="Align centre" active={el.align === "center"} onClick={() => onPatch({ align: "center" })} />
            <ToolButton icon="alignRight" label="Align right" active={el.align === "right"} onClick={() => onPatch({ align: "right" })} />
          </div>
          <h4 className="mb-1.5 text-xs text-muted">Colour</h4>
          <ColorPicker value={el.fill} onChange={(c) => c && onPatch({ fill: c }, key("fill"))} />
          <div className="mt-3">
            <Slider label="Letter spacing" value={el.letterSpacing} min={-10} max={60} onChange={(v) => onPatch({ letterSpacing: v }, key("ls"))} />
            <h4 className="mb-1.5 text-xs text-muted">Outline</h4>
            <ColorPicker value={el.stroke} allowNone onChange={(c) => onPatch({ stroke: c, strokeWidth: c ? Math.max(el.strokeWidth, 3) : 0 }, key("stroke"))} />
            {el.stroke ? <Slider label="Outline width" value={el.strokeWidth} min={0} max={30} onChange={(v) => onPatch({ strokeWidth: v }, key("sw"))} /> : null}
          </div>
        </Section>
      ) : null}

      {el.type === "shape" ? (
        <Section title="Shape">
          {el.shape !== "line" ? (
            <>
              <h4 className="mb-1.5 text-xs text-muted">Fill</h4>
              <ColorPicker value={el.fill} allowNone onChange={(c) => onPatch({ fill: c }, key("fill"))} testId="shape-fill" />
            </>
          ) : null}
          <h4 className="mb-1.5 mt-3 text-xs text-muted">{el.shape === "line" ? "Colour" : "Border"}</h4>
          <ColorPicker
            value={el.stroke}
            allowNone={el.shape !== "line"}
            onChange={(c) => onPatch({ stroke: c, strokeWidth: c ? Math.max(el.strokeWidth, 4) : 0 }, key("stroke"))}
          />
          {el.stroke ? <Slider label={el.shape === "line" ? "Thickness" : "Border width"} value={el.strokeWidth} min={1} max={80} onChange={(v) => onPatch({ strokeWidth: v }, key("sw"))} /> : null}
          {el.shape === "rect" ? <Slider label="Rounded corners" value={el.cornerRadius} min={0} max={300} onChange={(v) => onPatch({ cornerRadius: v }, key("cr"))} /> : null}
        </Section>
      ) : null}

      {el.type === "icon" ? (
        <Section title="Icon">
          <h4 className="mb-1.5 text-xs text-muted">Colour</h4>
          <ColorPicker value={el.color} onChange={(c) => c && onPatch({ color: c }, key("color"))} testId="icon-color" />
          <div className="mt-3">
            <Slider label="Line width" value={el.lineWidth} min={0.5} max={4} step={0.25} onChange={(v) => onPatch({ lineWidth: v }, key("lw"))} />
          </div>
        </Section>
      ) : null}

      {el.type === "image" ? (
        <Section title="Adjust picture">
          <FilterSliders value={el.filters} onChange={(filters, k) => onPatch({ filters }, key(k))} />
        </Section>
      ) : null}

      <Section title="Arrange">
        <Slider label="Transparency" value={Math.round((1 - el.opacity) * 100)} min={0} max={100} unit="%" onChange={(v) => onPatch({ opacity: 1 - v / 100 }, key("op"))} />
        <Slider label="Rotate" value={Math.round(el.rotation)} min={-180} max={180} unit="°" onChange={(v) => onPatch({ rotation: v }, key("rot"))} />
        <div className="mb-3 grid grid-cols-2 gap-2">
          <Num label="X" value={el.x} onChange={(v) => onPatch({ x: v }, key("x"))} />
          <Num label="Y" value={el.y} onChange={(v) => onPatch({ y: v }, key("y"))} />
          <Num label="Width" value={el.width} min={1} onChange={(v) => onPatch({ width: Math.max(1, v) }, key("w"))} />
          <Num label="Height" value={el.height} min={1} onChange={(v) => onPatch({ height: Math.max(1, v) }, key("h"))} />
        </div>
        <div className="mb-3 flex flex-wrap gap-1">
          <ToolButton icon="centerH" label="Centre left–right" onClick={() => props.onCentre("x")} testId="centre-x" />
          <ToolButton icon="centerV" label="Centre top–bottom" onClick={() => props.onCentre("y")} />
          <ToolButton icon="up" label="Bring forward" onClick={() => props.onMove(1)} />
          <ToolButton icon="down" label="Send backward" onClick={() => props.onMove(-1)} />
        </div>
        <Toggle
          label="Under the guest photos"
          hint="Only shows around the photos, e.g. a white card as a photo border."
          checked={el.behindPhotos}
          onChange={(v) => onPatch({ behindPhotos: v })}
          testId="behind-photos"
        />
        <Toggle label="Lock (can't be moved)" checked={el.locked} onChange={(v) => onPatch({ locked: v })} />
      </Section>
    </>
  );
}

function SlotProperties(props: {
  index: number;
  slot: FrameSlot;
  count: number;
  pair: boolean;
  onPatch: (s: FrameSlot, key?: string) => void;
  onDelete: () => void;
}) {
  const { slot } = props;
  const k = (s: string) => `slot-${props.index}-${s}`;
  return (
    <>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold">Photo {props.index + 1}</h2>
        <ToolButton icon="trash" label="Remove photo box" onClick={props.onDelete} disabled={props.count <= 1} testId="delete-slot" />
      </div>
      <p className="mb-3 text-xs text-muted">
        The guest&apos;s photo goes here, cropped to fill the box.{props.pair ? " The right strip gets the same box." : ""}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Num label="X" value={slot.x} onChange={(v) => props.onPatch({ ...slot, x: v }, k("x"))} />
        <Num label="Y" value={slot.y} onChange={(v) => props.onPatch({ ...slot, y: v }, k("y"))} />
        <Num label="Width" value={slot.width} min={60} onChange={(v) => props.onPatch({ ...slot, width: v }, k("w"))} />
        <Num label="Height" value={slot.height} min={60} onChange={(v) => props.onPatch({ ...slot, height: v }, k("h"))} />
      </div>
    </>
  );
}

function NothingSelected({ doc }: { doc: DesignDoc }) {
  return (
    <div className="text-sm text-muted">
      <h2 className="mb-2 text-sm font-semibold text-ink">Tips</h2>
      <ul className="list-disc space-y-1.5 pl-4 text-xs">
        <li>Click something on the frame to change it. Drag the corners to resize, the round handle to rotate.</li>
        <li>Grey boxes are where the {doc.slots.length} guest photo{doc.slots.length === 1 ? "" : "s"} go. Click one to move or resize it.</li>
        <li>Double-click text to type.</li>
        <li>Ctrl+Z undo · Ctrl+Y redo · Ctrl+D duplicate · Del delete · arrows nudge (Shift = 10 px) · Ctrl+S save.</li>
        <li>Drafts save on their own every few seconds once saved the first time.</li>
      </ul>
    </div>
  );
}
