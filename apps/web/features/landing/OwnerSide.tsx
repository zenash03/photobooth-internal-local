"use client";

import { cx } from "@/components/ui";
import { LOOKS, PRICE, lookLabel, useBooth } from "./BoothContext";

const rupiah = (n: number) => `Rp ${n.toLocaleString("id-ID")}`;
const time = (d: Date) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;

/** What the booth's owner sees of the session the visitor just had, and what they can change. */
export function OwnerSide() {
  const b = useBooth();
  const t = b.T.owner;
  const money = (b.sessions === 1 ? t.oneSession : t.sessions).replace("{amount}", rupiah(b.sessions * PRICE)).replace("{n}", String(b.sessions));
  return (
    <div className="grid items-start gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <div className="min-w-0">
        <h2 className="max-w-[17ch] text-[clamp(2.375rem,5vw,4.25rem)] leading-[0.98] tracking-[-0.045em]">{t.title}</h2>
        <p className="mt-5 max-w-[48ch] text-[1.0625rem] leading-relaxed">{t.body}</p>

        <fieldset className="mt-9">
          <legend className="text-sm font-semibold">{t.look}</legend>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {LOOKS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === b.look}
                data-testid={`owner-look-${id}`}
                onClick={() => id !== b.look && b.setLook(id)}
                className={cx(
                  "min-h-11 rounded-md border border-paper px-4 text-sm font-semibold transition-colors focus-visible:outline-paper",
                  id === b.look ? "bg-paper text-ink" : "hover:bg-paper/15",
                )}
              >
                {lookLabel(id)}
              </button>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 flex flex-wrap items-end gap-4">
          <label className="block w-full max-w-64 text-sm font-semibold">
            {t.name}
            <input
              value={b.name}
              maxLength={24}
              onChange={(e) => b.setName(e.target.value)}
              data-testid="owner-name"
              className="mt-2 block h-11 w-full rounded-md bg-paper px-3 text-[0.9375rem] font-normal text-ink focus-visible:outline-paper"
            />
          </label>
          <button
            type="button"
            onClick={() => b.setOn(!b.on)}
            data-testid="owner-power"
            className="min-h-11 rounded-md bg-ink px-5 text-sm font-semibold text-paper hover:bg-accent-600 focus-visible:outline-paper"
          >
            {b.on ? t.turnOff : t.turnOn}
          </button>
        </div>
        <p className="mt-4 max-w-[52ch] text-sm leading-relaxed">{t.offHint}</p>
      </div>

      <div className="relative min-w-0 rotate-[1.2deg] bg-paper p-6 text-ink sm:p-8" data-testid="owner-list">
        <span aria-hidden className="tape -top-3 left-8 -rotate-6" />
        <span aria-hidden className="tape -top-3 right-10 rotate-3" />
        <p className="font-display text-[1.75rem] leading-snug">
          {b.sessions ? money : t.nothing} <span className={b.on ? undefined : "text-brand-600"}>{b.on ? t.running : t.isOff}</span>
        </p>
        {b.log.length ? (
          <ol className="mt-5 h-[19rem] overflow-y-auto border-t border-line" aria-label={t.list} tabIndex={0}>
            {b.log.slice(0, 40).map((l) => (
              <li key={l.id} className="log-in flex gap-4 border-b border-line py-2.5 text-[0.9375rem]">
                <time className="num shrink-0 text-muted">{time(l.at)}</time>
                <span>{t.events[l.event].replace("{n}", String(l.n ?? "")).replace("{look}", l.look ? lookLabel(l.look) : "")}</span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="mt-5 border-t border-line pt-3">
            <a href="#booth" className="inline-flex min-h-11 items-center font-semibold text-brand-600 underline underline-offset-4">
              {t.goPress}
            </a>
          </div>
        )}
        <p className="mt-4 text-sm text-muted">{t.example}</p>
      </div>
    </div>
  );
}
