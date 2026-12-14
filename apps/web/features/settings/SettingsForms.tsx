"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import { addMember, removeServerKey, saveBusiness, savePaymentSettings, type FormState } from "./actions";

const initial: FormState = { error: null, ok: null, values: {} };

export function BusinessForm({ slug, name, contactPhone }: { slug: string; name: string; contactPhone: string | null }) {
  const [state, action, pending] = useActionState(saveBusiness.bind(null, slug), initial);
  return (
    <form action={action} key={JSON.stringify(state.values)} className="space-y-4">
      <Field label="Business name">
        <input name="name" required maxLength={80} defaultValue={state.values["name"] ?? name} className={inputClass} />
      </Field>
      <Field label="Contact phone / WhatsApp" hint="So our team can reach you about licenses.">
        <input name="contactPhone" maxLength={30} defaultValue={state.values["contactPhone"] ?? contactPhone ?? ""} placeholder="+62 812…" className={inputClass} />
      </Field>
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
      <Button type="submit" disabled={pending}>Save</Button>
    </form>
  );
}

type Org = { paymentMode: "OWN" | "CENTRAL"; midtransEnvironment: "SANDBOX" | "PRODUCTION"; midtransServerKeyHint: string | null };

export function PaymentSettingsForm({ slug, org, canChangeMode }: { slug: string; org: Org; canChangeMode: boolean }) {
  const [state, action, pending] = useActionState(savePaymentSettings.bind(null, slug), initial);
  const editable = org.paymentMode === "OWN" || canChangeMode;
  return (
    <div className="space-y-4">
      <form action={action} key={JSON.stringify(state.values)} className="space-y-4">
        {canChangeMode ? (
          <Field label="Whose Midtrans account guests pay into" hint="Staff only.">
            <select name="paymentMode" defaultValue={state.values["paymentMode"] || org.paymentMode} className={inputClass}>
              <option value="OWN">The business&apos;s own Midtrans account</option>
              <option value="CENTRAL">Snap2Snap central Midtrans account</option>
            </select>
          </Field>
        ) : (
          <p className="text-sm text-ink">
            Guests pay into:{" "}
            <span className="font-semibold">{org.paymentMode === "OWN" ? "your own Midtrans account" : "the central Snap2Snap account"}</span>
            {org.paymentMode === "CENTRAL" ? ". We settle your paid total to you. Nothing to set up here." : null}
          </p>
        )}
        {editable ? (
          <>
            <Field label="Environment" hint="Sandbox for testing (no real money). Production for real guests.">
              <select name="environment" defaultValue={state.values["environment"] || org.midtransEnvironment} className={inputClass}>
                <option value="SANDBOX">Sandbox</option>
                <option value="PRODUCTION">Production</option>
              </select>
            </Field>
            <Field
              label={org.midtransServerKeyHint ? `Server key (saved, ends in …${org.midtransServerKeyHint})` : "Server key"}
              hint="Midtrans dashboard → Settings → Access Keys. Stored encrypted and never shown again. Leave empty to keep the saved key."
            >
              <input name="serverKey" type="password" autoComplete="off" placeholder={org.midtransServerKeyHint ? "••••••••" : "SB-Mid-server-…"} className={inputClass} />
            </Field>
          </>
        ) : (
          <input type="hidden" name="environment" value={org.midtransEnvironment} />
        )}
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
        {editable ? <Button type="submit" disabled={pending}>{pending ? "Checking with Midtrans…" : "Save"}</Button> : null}
      </form>
      {org.midtransServerKeyHint ? (
        <form action={removeServerKey.bind(null, slug)}>
          <button type="submit" className="text-xs font-semibold text-bad hover:underline">Remove saved key</button>
        </form>
      ) : null}
    </div>
  );
}

export function AddMemberForm({ slug, canAddOwner }: { slug: string; canAddOwner: boolean }) {
  const [state, action, pending] = useActionState(addMember.bind(null, slug), initial);
  return (
    <form action={action} key={JSON.stringify(state.values) + (state.ok ?? "")} className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end">
      <Field label="Email">
        <input name="email" type="email" required defaultValue={state.values["email"]} placeholder="crew@yourbusiness.com" className={inputClass} />
      </Field>
      <Field label="Role">
        <select name="role" defaultValue={state.values["role"] || "OPERATOR"} className={inputClass}>
          {canAddOwner ? <option value="OWNER">Owner</option> : null}
          <option value="ADMIN">Admin</option>
          <option value="OPERATOR">Operator</option>
          <option value="VIEWER">Viewer</option>
        </select>
      </Field>
      <Button type="submit" disabled={pending}>Add</Button>
      <div className="sm:col-span-3">
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
      </div>
    </form>
  );
}
