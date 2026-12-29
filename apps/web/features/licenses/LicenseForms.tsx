"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import {
  createLicense,
  requestLicense,
  resetLicenseBinding,
  setLicenseEnabled,
  updateLicenseExpiry,
  type ActionResult,
  type CreateLicenseState,
  type RequestState,
} from "./actions";

const initialCreate: CreateLicenseState = { error: null, created: null, values: {} };
const initial: ActionResult = { error: null, ok: null };

export function RequestLicenseForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(requestLicense.bind(null, slug), { error: null, sent: false, values: {} } as RequestState);
  return (
    <form
      action={action}
      key={JSON.stringify(state.values)}
      className="grid gap-4 sm:grid-cols-[2fr_6rem] lg:grid-cols-[2fr_6rem_3fr_auto] lg:items-end"
    >
      <Field label="Photobox name">
        <input name="photoboxName" required maxLength={100} defaultValue={state.values["photoboxName"]} placeholder="Booth Grand Indonesia" className={inputClass} />
      </Field>
      <Field label="How many">
        <input name="quantity" type="number" min={1} max={20} defaultValue={state.values["quantity"] ?? "1"} className={inputClass} />
      </Field>
      <Field label="Note (optional)">
        <input name="note" maxLength={500} defaultValue={state.values["note"]} placeholder="Lifetime or monthly? Event dates?" className={inputClass} />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? "Sending…" : "Request license"}</Button>
      <div className="sm:col-span-2 lg:col-span-4">
        <FormError message={state.error} />
        {state.sent ? <FormSuccess message="Request sent. Our team will contact you with the key." /> : null}
      </div>
    </form>
  );
}

export function CreateLicenseForm({ slug, requestId, defaultLabel }: { slug: string; requestId?: string; defaultLabel?: string }) {
  const [state, action, pending] = useActionState(createLicense.bind(null, slug), initialCreate);
  const [type, setType] = useState<"LIFETIME" | "EXPIRING">("EXPIRING");
  return (
    <div className="space-y-4">
      {state.created ? <NewKey label={state.created.label} licenseKey={state.created.key} /> : null}
      {(
        <form action={action} key={JSON.stringify(state.values) + (requestId ?? "")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_auto] lg:items-end">
          {requestId ? <input type="hidden" name="requestId" value={requestId} /> : null}
          <Field label="Name">
            <input name="label" defaultValue={state.values["label"] ?? defaultLabel} required maxLength={100} placeholder="Booth Grand Indonesia" className={inputClass} />
          </Field>
          <Field label="Duration">
            <select name="type" value={type} onChange={(e) => setType(e.target.value as "LIFETIME" | "EXPIRING")} className={inputClass}>
              <option value="EXPIRING">Expires on a date</option>
              <option value="LIFETIME">Lifetime</option>
            </select>
          </Field>
          {type === "EXPIRING" ? (
            <Field label="Expires on">
              <input name="expiresAt" type="date" defaultValue={state.values["expiresAt"]} required className={inputClass} />
            </Field>
          ) : (
            <div className="hidden lg:block" />
          )}
          <Button type="submit" disabled={pending}>{pending ? "Generating…" : "Generate key"}</Button>
          <div className="sm:col-span-2 lg:col-span-4">
            <FormError message={state.error} />
          </div>
        </form>
      )}
    </div>
  );
}

function NewKey({ label, licenseKey }: { label: string; licenseKey: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="border border-line-strong border-l-[3px] border-l-ok bg-paper p-4">
      <p className="label text-ok">Key issued, shown once</p>
      <p className="mt-1 text-sm font-medium text-ink">License key for “{label}”</p>
      <p className="mt-0.5 text-xs text-muted">Copy it now and send it to the owner. It is shown only once and cannot be recovered.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="border border-dashed border-line-strong bg-cream px-3 py-2 font-mono text-base tracking-[0.08em] text-ink" data-testid="new-license-key">
          {licenseKey}
        </code>
        <Button type="button" variant="secondary" onClick={() => void navigator.clipboard.writeText(licenseKey).then(() => setCopied(true))}>
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}

export function ToggleLicenseForm({ slug, licenseId, enabled }: { slug: string; licenseId: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(setLicenseEnabled.bind(null, slug), initial);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (enabled && !confirm("Turn this license off? The booth will stop accepting new sessions within about a minute.")) {
          e.preventDefault();
        }
      }}
      className="space-y-3"
    >
      <input type="hidden" name="licenseId" value={licenseId} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      {enabled ? (
        <Field label="Reason (shown on the booth)" hint="Optional, e.g. “Payment overdue”.">
          <input name="reason" maxLength={300} className={inputClass} />
        </Field>
      ) : null}
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
      <Button type="submit" variant={enabled ? "danger" : "primary"} disabled={pending}>
        {enabled ? "Turn license off" : "Turn license on"}
      </Button>
      <p className="text-xs text-muted">
        {enabled
          ? "The booth stops accepting new sessions within about a minute. A session already in progress can finish."
          : "The booth can start sessions again after its next check-in."}
      </p>
    </form>
  );
}

export function ExpiryForm({ slug, licenseId, type: initialType, expiresAt }: { slug: string; licenseId: string; type: "LIFETIME" | "EXPIRING"; expiresAt: string | null }) {
  const [state, action, pending] = useActionState(updateLicenseExpiry.bind(null, slug), initial);
  const [type, setType] = useState(initialType);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="licenseId" value={licenseId} />
      <Field label="Duration">
        <select name="type" value={type} onChange={(e) => setType(e.target.value as typeof type)} className={inputClass}>
          <option value="EXPIRING">Expires on a date</option>
          <option value="LIFETIME">Lifetime</option>
        </select>
      </Field>
      {type === "EXPIRING" ? (
        <Field label="Expires on" hint="The license ends at 23:59 WIB on this day.">
          <input name="expiresAt" type="date" required defaultValue={expiresAt ?? ""} className={inputClass} />
        </Field>
      ) : null}
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
      <Button type="submit" variant="secondary" disabled={pending}>Save duration</Button>
    </form>
  );
}

export function ResetBindingForm({ slug, licenseId }: { slug: string; licenseId: string }) {
  const [state, action, pending] = useActionState(resetLicenseBinding.bind(null, slug), initial);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Unbind this license from its PC? The booth keeps its identity and can still report health. Licensed sessions stay off until the key is activated on a photobox.")) e.preventDefault();
      }}
      className="space-y-2"
    >
      <input type="hidden" name="licenseId" value={licenseId} />
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
      <Button type="submit" variant="secondary" disabled={pending}>Reset PC binding</Button>
    </form>
  );
}
