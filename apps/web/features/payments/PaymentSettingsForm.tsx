"use client";

import { useActionState } from "react";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import { removeServerKey, savePaymentSettings, type PaymentSettingsState } from "./actions";

type Org = {
  id: string;
  paymentMode: "OWN" | "CENTRAL";
  midtransEnvironment: "SANDBOX" | "PRODUCTION";
  midtransServerKeyHint: string | null;
};

export function PaymentSettingsForm({ org, canChangeMode }: { org: Org; canChangeMode: boolean }) {
  const [state, action, pending] = useActionState<PaymentSettingsState, FormData>(savePaymentSettings, {
    error: null,
    message: null,
    values: {},
  });
  const mode = (state.values["paymentMode"] || org.paymentMode) as Org["paymentMode"];
  return (
    <div className="space-y-4">
      <form action={action} key={JSON.stringify(state.values)} className="space-y-4">
        <input type="hidden" name="organizationId" value={org.id} />
        {canChangeMode ? (
          <Field label="Whose Midtrans account guests pay into">
            <select name="paymentMode" defaultValue={mode} className={inputClass}>
              <option value="OWN">Owner&apos;s own Midtrans account</option>
              <option value="CENTRAL">Our central Midtrans account</option>
            </select>
          </Field>
        ) : (
          <p className="text-sm text-zinc-700">
            Guests pay into:{" "}
            <span className="font-medium text-zinc-900">{org.paymentMode === "OWN" ? "your own Midtrans account" : "the central Snap2Snap account"}</span>
            {org.paymentMode === "CENTRAL" ? ". We settle your paid total to you. Nothing to set up here." : null}
          </p>
        )}
        {org.paymentMode === "OWN" || canChangeMode ? (
          <>
            <Field label="Environment" hint="Sandbox for testing (no real money). Production for real guests.">
              <select name="environment" defaultValue={state.values["environment"] || org.midtransEnvironment} className={inputClass}>
                <option value="SANDBOX">Sandbox</option>
                <option value="PRODUCTION">Production</option>
              </select>
            </Field>
            <Field
              label={org.midtransServerKeyHint ? `Server key (saved, ends in …${org.midtransServerKeyHint})` : "Server key"}
              hint="Midtrans dashboard → Settings → Access Keys. Stored encrypted; never shown again. Leave empty to keep the saved key. Only used when guests pay into the owner's own account."
            >
              <input name="serverKey" type="password" autoComplete="off" placeholder={org.midtransServerKeyHint ? "••••••••" : "SB-Mid-server-…"} className={inputClass} />
            </Field>
          </>
        ) : (
          <input type="hidden" name="environment" value={org.midtransEnvironment} />
        )}
        <FormError message={state.error} />
        {state.message ? <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{state.message}</p> : null}
        {org.paymentMode === "OWN" || canChangeMode ? (
          <Button type="submit" disabled={pending}>
            {pending ? "Checking with Midtrans…" : "Save"}
          </Button>
        ) : null}
      </form>
      {org.midtransServerKeyHint ? (
        <form action={removeServerKey}>
          <input type="hidden" name="organizationId" value={org.id} />
          <button type="submit" className="text-xs font-medium text-red-700 hover:underline">
            Remove saved key
          </button>
        </form>
      ) : null}
    </div>
  );
}
