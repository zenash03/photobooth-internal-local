"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import { createLicense, type CreateLicenseState } from "./actions";

const initial: CreateLicenseState = { error: null, created: null, values: {} };

export function CreateLicenseForm({ owners }: { owners: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState(createLicense, initial);
  const [type, setType] = useState<"LIFETIME" | "EXPIRING">("EXPIRING");

  if (owners.length === 0) {
    return <p className="text-sm text-zinc-500">Create an owner first, then generate licenses for them.</p>;
  }

  return (
    <div className="space-y-4">
      {state.created ? <NewKey label={state.created.label} licenseKey={state.created.key} /> : null}
      <form action={action} key={JSON.stringify(state.values)} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <Field label="Owner">
          <select name="organizationId" required className={inputClass} defaultValue={state.values["organizationId"] ?? ""}>
            <option value="" disabled>
              Choose…
            </option>
            {owners.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Name">
          <input name="label" defaultValue={state.values["label"]} required maxLength={100} placeholder="Booth Grand Indonesia" className={inputClass} />
        </Field>
        <Field label="Duration">
          <select
            name="type"
            value={type}
            onChange={(e) => setType(e.target.value as "LIFETIME" | "EXPIRING")}
            className={inputClass}
          >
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
        <div className="sm:col-span-2 lg:col-span-4">
          <FormError message={state.error} />
          <Button type="submit" disabled={pending} className="mt-2">
            {pending ? "Generating…" : "Generate license key"}
          </Button>
        </div>
      </form>
    </div>
  );
}

function NewKey({ label, licenseKey }: { label: string; licenseKey: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-sm font-medium text-emerald-900">License key for “{label}” created</p>
      <p className="mt-1 text-xs text-emerald-800">Copy it now: it is shown only once and cannot be recovered.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <code className="rounded-md bg-white px-3 py-2 font-mono text-base tracking-wider text-zinc-900 ring-1 ring-emerald-200" data-testid="new-license-key">
          {licenseKey}
        </code>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void navigator.clipboard.writeText(licenseKey).then(() => setCopied(true));
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  );
}
