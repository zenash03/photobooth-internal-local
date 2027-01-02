"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { requestAccount, type LeadFormState } from "@/features/leads/public-actions";
import { LEAD_BOOTHS, type LeadField } from "@/lib/partner-lead";
import type { Lang, LandingText } from "./content";

const INPUT = "mt-2 block min-h-12 w-full rounded-md bg-cream px-3 py-2.5 text-base font-normal text-ink ring-1 ring-inset placeholder:text-muted focus:ring-2 focus:ring-ink focus:outline-none";
const initial: LeadFormState = { error: null, sent: null, values: {} };

/** Ask for an account. The team answers on WhatsApp; nothing is created until they approve. */
export function PartnerForm({ t, lang }: { t: LandingText["partner"]; lang: Lang }) {
  const [state, action, pending] = useActionState(requestAccount, initial);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.sent) box.current?.focus();
    else if (state.error) box.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  const field = (name: LeadField, input: (props: { name: LeadField; defaultValue: string; className: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode, wide = false) => {
    const bad = state.error === name;
    return (
      <div className={wide ? "sm:col-span-2" : undefined}>
        <label className="block text-sm font-semibold">
          {t[name]}
          {input({
            name,
            defaultValue: state.values[name] ?? "",
            className: cx(INPUT, bad ? "ring-bad" : "ring-line-strong"),
            "aria-invalid": bad,
            "aria-describedby": bad ? `lead-${name}-error` : undefined,
          })}
        </label>
        {bad ? (
          <p id={`lead-${name}-error`} className="mt-1.5 text-sm text-bad" role="alert">
            {t.errors[name]}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <div ref={box} tabIndex={-1} className="relative min-w-0 bg-paper p-6 outline-none sm:p-9" data-testid="partner-form">
      <span aria-hidden className="tape -top-3 left-10 -rotate-6" />
      {state.sent ? (
        <div role="status" className="py-6">
          <p className="font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-tight break-words">{t.sentTitle.replace("{name}", () => state.sent?.name ?? "")}</p>
          <p className="mt-4 max-w-[44ch] text-[1.0625rem] leading-relaxed">{t.sentBody.replace("{phone}", state.sent.phone)}</p>
        </div>
      ) : (
        <form action={action} noValidate key={JSON.stringify(state.values)} className="grid gap-5 sm:grid-cols-2">
          <input type="hidden" name="locale" value={lang} />
          <div className="absolute -left-[9999px]" aria-hidden>
            <label>
              Website
              <input name="website" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          {field("name", (p) => <input {...p} required maxLength={80} autoComplete="name" />)}
          {field("business", (p) => <input {...p} required maxLength={80} autoComplete="organization" />)}
          {field("phone", (p) => <input {...p} required maxLength={40} type="tel" autoComplete="tel" placeholder="0812 3456 7890" />)}
          {field("email", (p) => <input {...p} required maxLength={254} type="email" autoComplete="email" />)}
          {field("city", (p) => <input {...p} required maxLength={80} autoComplete="address-level2" />)}
          {field("booths", ({ defaultValue, ...p }) => (
            <select {...p} required defaultValue={defaultValue || "0"}>
              {LEAD_BOOTHS.map((b) => (
                <option key={b} value={b}>
                  {t.boothOptions[b]}
                </option>
              ))}
            </select>
          ))}
          {field("note", (p) => <textarea {...p} rows={3} maxLength={1000} placeholder={t.notePlaceholder} />, true)}
          <div className="sm:col-span-2">
            {state.error === "busy" || state.error === "failed" ? (
              <p role="alert" className="mb-4 rounded-md bg-bad-50 px-3 py-2 text-sm text-bad">
                {t.errors[state.error]}
              </p>
            ) : null}
            <button type="submit" disabled={pending} className="inline-flex min-h-12 items-center rounded-md bg-brand px-6 font-semibold text-white transition-colors hover:bg-brand-600 disabled:opacity-50">
              {pending ? t.sending : t.send}
            </button>
            <p className="mt-3 text-sm text-muted">{t.privacy}</p>
          </div>
        </form>
      )}
    </div>
  );
}
