"use client";

import { useActionState, useState } from "react";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import {
  resetLicenseBinding,
  setLicenseEnabled,
  updateLicenseExpiry,
  type ActionResult,
} from "./actions";

const initial: ActionResult = { error: null, ok: false };

export function ToggleLicenseForm({ licenseId, enabled }: { licenseId: string; enabled: boolean }) {
  const [state, action, pending] = useActionState(setLicenseEnabled, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="licenseId" value={licenseId} />
      <input type="hidden" name="enabled" value={enabled ? "false" : "true"} />
      {enabled ? (
        <Field label="Reason (shown on the booth)" hint="Optional, e.g. “Payment overdue”.">
          <input name="reason" maxLength={300} className={inputClass} />
        </Field>
      ) : null}
      <FormError message={state.error} />
      <Button type="submit" variant={enabled ? "danger" : "primary"} disabled={pending}>
        {enabled ? "Turn license off" : "Turn license on"}
      </Button>
      <p className="text-xs text-zinc-500">
        {enabled
          ? "The booth stops accepting new sessions within about a minute. A session already in progress can finish."
          : "The booth can start sessions again after its next check-in."}
      </p>
    </form>
  );
}

export function ExpiryForm({
  licenseId,
  type: initialType,
  expiresAt,
}: {
  licenseId: string;
  type: "LIFETIME" | "EXPIRING";
  expiresAt: string | null; // YYYY-MM-DD
}) {
  const [state, action, pending] = useActionState(updateLicenseExpiry, initial);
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
      {state.ok ? <p className="text-sm text-emerald-700">Saved.</p> : null}
      <Button type="submit" variant="secondary" disabled={pending}>
        Save duration
      </Button>
    </form>
  );
}

export function ResetBindingForm({ licenseId }: { licenseId: string }) {
  const [state, action, pending] = useActionState(resetLicenseBinding, initial);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Unbind this license from its PC? The booth will stop working until the key is activated again.")) {
          e.preventDefault();
        }
      }}
      className="space-y-2"
    >
      <input type="hidden" name="licenseId" value={licenseId} />
      <FormError message={state.error} />
      <Button type="submit" variant="secondary" disabled={pending}>
        Reset PC binding
      </Button>
    </form>
  );
}
