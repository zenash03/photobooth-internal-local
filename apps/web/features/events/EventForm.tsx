"use client";

import type { BoothThemeDoc } from "@memori-abadi/contracts";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, Card, CardTitle, Field, FormError, inputClass } from "@/components/ui";
import { BoothFontFaces, BoothPreview } from "@/features/booth-look/BoothPreview";
import { lookAssetMap } from "@/features/booth-look/urls";
import { createEvent, deleteEvent, saveEvent, type EventInput } from "./actions";

export type EventFormOptions = {
  photoboxes: Array<{ id: string; name: string }>;
  frames: Array<{ id: string; name: string; previewUrl: string; formatLabel: string; staff: boolean }>;
  looks: Array<{ id: string; name: string; doc: BoothThemeDoc; isDefault: boolean }>;
};

type Props = {
  slug: string;
  /** null = a new event. */
  eventId: string | null;
  initial: EventInput;
  options: EventFormOptions;
};

export function EventForm({ slug, eventId, initial, options }: Props) {
  const router = useRouter();
  const [v, setV] = useState<EventInput>(initial);
  const [allBoxes, setAllBoxes] = useState(initial.photoboxIds.length === 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<EventInput>) => setV((x) => ({ ...x, ...patch }));
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const look = options.looks.find((l) => l.id === v.boothThemeId) ?? null;
  const base = `/t/${slug}/events`;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const input = { ...v, photoboxIds: allBoxes ? [] : v.photoboxIds };
    const r = eventId ? await saveEvent(slug, eventId, input) : await createEvent(slug, input);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`${base}?saved=1`);
    router.refresh();
  };

  return (
    <div className="space-y-5">
      <BoothFontFaces />
      <Card>
        <CardTitle>1. The event</CardTitle>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-3">
            <Field label="Name" hint="Only you see this, e.g. “Wedding Rina & Budi” or “Grand Mall Christmas fair”.">
              <input className={inputClass} value={v.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} data-testid="event-name" />
            </Field>
          </div>
          <Field label="Starts (WIB)">
            <input type="datetime-local" className={inputClass} value={v.startsAt} onChange={(e) => set({ startsAt: e.target.value })} data-testid="event-start" />
          </Field>
          <Field label="Ends (WIB)">
            <input type="datetime-local" className={inputClass} value={v.endsAt} min={v.startsAt} onChange={(e) => set({ endsAt: e.target.value })} data-testid="event-end" />
          </Field>
        </div>
        <p className="mt-3 text-xs text-muted">Booths switch within about 5 minutes after the start and back after the end, always between guests.</p>
      </Card>

      <Card>
        <CardTitle>2. Photoboxes</CardTitle>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={allBoxes} onChange={() => setAllBoxes(true)} data-testid="event-all-boxes" /> All photoboxes ({options.photoboxes.length})
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!allBoxes} onChange={() => setAllBoxes(false)} data-testid="event-some-boxes" /> Only these:
          </label>
        </div>
        {!allBoxes ? (
          options.photoboxes.length ? (
            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {options.photoboxes.map((b) => (
                <label key={b.id} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm ring-1 ring-line">
                  <input type="checkbox" checked={v.photoboxIds.includes(b.id)} onChange={() => set({ photoboxIds: toggle(v.photoboxIds, b.id) })} data-testid={`event-box-${b.id}`} />
                  {b.name}
                </label>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-muted">No photoboxes yet.</p>
          )
        ) : null}
      </Card>

      <Card>
        <CardTitle>3. Frames for this event</CardTitle>
        <p className="mb-4 text-sm text-muted">
          During the event, booths show only these frames, in the order you click them. A frame used by an event is kept for your events:
          it stays hidden on normal days until you remove it from the event or delete the event.
        </p>
        {options.frames.length ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" data-testid="event-frames">
            {options.frames.map((f) => {
              const pos = v.frameIds.indexOf(f.id);
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={pos >= 0}
                  onClick={() => set({ frameIds: toggle(v.frameIds, f.id) })}
                  data-testid={`event-frame-${f.id}`}
                  className={`relative flex flex-col items-center gap-1.5 rounded-xl p-2 text-left ring-1 transition ${pos >= 0 ? "bg-brand-50 ring-2 ring-brand" : "ring-line hover:bg-cream"}`}
                >
                  {pos >= 0 ? (
                    <span className="absolute top-1.5 left-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{pos + 1}</span>
                  ) : null}
                  <span className="flex h-28 w-full items-center justify-center rounded-md bg-cream-200 p-1">
                    {/* eslint-disable-next-line @next/next/no-img-element -- private image behind the session */}
                    <img src={f.previewUrl} alt="" loading="lazy" className="max-h-full max-w-full rounded-sm" />
                  </span>
                  <span className="w-full truncate text-xs font-medium text-ink">{f.name}</span>
                  <span className="w-full truncate text-[11px] text-muted">
                    {f.formatLabel}
                    {f.staff ? " · MemoriAbadi" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted">
            No frames yet. <a className="font-medium text-brand-600 underline" href={`/t/${slug}/frames/new`}>Upload a frame</a> first.
          </p>
        )}
        <p className="mt-3 text-xs text-muted">{v.frameIds.length ? `${v.frameIds.length} chosen.` : "None chosen: booths keep their usual frames during the event."}</p>
      </Card>

      <Card>
        <CardTitle>4. Booth look</CardTitle>
        <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <Field label="Look during the event" hint="Colours, logo and words on the booth screens. Make a special look on the Booth look page.">
            <select className={inputClass} value={v.boothThemeId ?? ""} onChange={(e) => set({ boothThemeId: e.target.value || null })} data-testid="event-look">
              <option value="">Keep the usual look</option>
              {options.looks.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                  {l.isDefault ? " (default)" : ""}
                </option>
              ))}
            </select>
          </Field>
          {look ? (
            <div className="rounded-2xl bg-ink p-2">
              <BoothPreview doc={look.doc} screen="start" assetUrls={lookAssetMap(look.doc)} className="pointer-events-none overflow-hidden rounded-xl" />
            </div>
          ) : (
            <p className="rounded-xl bg-cream px-4 py-6 text-center text-sm text-muted">The booths keep the look they have.</p>
          )}
        </div>
      </Card>

      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" onClick={submit} disabled={busy} data-testid="event-save">
          {busy ? "Saving…" : eventId ? "Save event" : "Create event"}
        </Button>
        <ButtonLink href={base} variant="secondary">
          Cancel
        </ButtonLink>
        {eventId ? (
          <button
            type="button"
            disabled={busy}
            className="ml-auto rounded-xl px-3 py-2 text-sm font-medium text-bad ring-1 ring-line hover:bg-bad-50"
            data-testid="event-delete"
            onClick={async () => {
              if (!window.confirm("Delete this event? Its frames go back to normal use.")) return;
              setBusy(true);
              const r = await deleteEvent(slug, eventId);
              setBusy(false);
              if (!r.ok) return setError(r.error);
              router.push(base);
              router.refresh();
            }}
          >
            Delete event
          </button>
        ) : null}
      </div>
    </div>
  );
}
