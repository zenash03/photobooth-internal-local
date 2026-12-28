"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import {
  addMember,
  removeServerKey,
  saveBusiness,
  savePaymentSettings,
  updateMember,
  type FormState,
} from "./actions";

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

type Org = {
  paymentMode: "OWN" | "CENTRAL";
  midtransEnvironment: "SANDBOX" | "PRODUCTION";
  midtransServerKeyHint: string | null;
  midtransSignatureSecretHint: string | null;
  midtransPrevSignatureSecretExpiresAt: string | null;
};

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
              <option value="CENTRAL">MemoriAbadi central Midtrans account</option>
            </select>
          </Field>
        ) : (
          <p className="border-l-2 border-ink bg-cream px-3 py-2 text-sm text-ink">
            Guests pay into:{" "}
            <span className="font-medium">{org.paymentMode === "OWN" ? "your own Midtrans account" : "the central MemoriAbadi account"}</span>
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
              hint="Midtrans dashboard → Settings → Access Keys → Server Keys. Used only for Core API charge, status, and cancel. Stored encrypted. Leave empty to keep the saved key."
            >
              <input name="serverKey" type="password" autoComplete="off" placeholder={org.midtransServerKeyHint ? "••••••••" : "SB-Mid-server-…"} className={inputClass} />
            </Field>
            <Field
              label={org.midtransSignatureSecretHint ? `Signature secret key (saved, ends in …${org.midtransSignatureSecretHint})` : "Signature secret key"}
              hint="Midtrans Access Keys → Signature Secret Key. Used only to verify payment notifications. Required for new QRIS charges. On legacy accounts this value may still look like a Server Key. Leave empty to keep the saved secret. Saving a new value keeps the previous secret for a short rotation window."
            >
              <input name="signatureSecret" type="password" autoComplete="off" placeholder={org.midtransSignatureSecretHint ? "••••••••" : "Signature Secret Key"} className={inputClass} />
            </Field>
            {org.midtransPrevSignatureSecretExpiresAt ? (
              <p className="text-xs text-muted">
                Previous Signature Secret is accepted only until {org.midtransPrevSignatureSecretExpiresAt}. Stored values are never shown.
              </p>
            ) : null}
          </>
        ) : (
          <input type="hidden" name="environment" value={org.midtransEnvironment} />
        )}
        <FormError message={state.error} />
        <FormSuccess message={state.ok} />
        {editable ? <Button type="submit" disabled={pending}>{pending ? "Checking with Midtrans…" : "Save"}</Button> : null}
      </form>
      {org.midtransServerKeyHint ? <RemoveServerKeyForm slug={slug} /> : null}
    </div>
  );
}

function RemoveServerKeyForm({ slug }: { slug: string }) {
  const [state, action, pending] = useActionState(removeServerKey.bind(null, slug), initial);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm("Remove the saved Midtrans server key? Booths cannot create QRIS payments until a key is saved again.")) {
          e.preventDefault();
        }
      }}
    >
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
      <button type="submit" disabled={pending} className="font-mono text-[0.6875rem] tracking-[0.06em] text-bad uppercase underline-offset-4 hover:underline">
        {pending ? "Removing…" : "Remove saved key"}
      </button>
    </form>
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

export function MemberRoleForm({
  slug,
  userId,
  email,
  role,
  canGrantOwner,
}: {
  slug: string;
  userId: string;
  email: string;
  role: string;
  canGrantOwner: boolean;
}) {
  const [state, action, pending] = useActionState(updateMember.bind(null, slug), initial);
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="op" value="role" />
      <div className="flex items-center gap-2">
        <select name="role" defaultValue={role} aria-label={`Role of ${email}`} className={`${inputClass} w-36 py-1.5`}>
          {canGrantOwner ? <option value="OWNER">Owner</option> : null}
          <option value="ADMIN">Admin</option>
          <option value="OPERATOR">Operator</option>
          <option value="VIEWER">Viewer</option>
        </select>
        <button type="submit" disabled={pending} className="font-mono text-[0.6875rem] tracking-[0.06em] text-ink uppercase underline underline-offset-4 hover:text-brand">
          {pending ? "Saving…" : "Change"}
        </button>
      </div>
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
    </form>
  );
}

export function RemoveMemberForm({ slug, userId, email }: { slug: string; userId: string; email: string }) {
  const [state, action, pending] = useActionState(updateMember.bind(null, slug), initial);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(`Remove ${email} from this business?`)) e.preventDefault();
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="userId" value={userId} />
      <input type="hidden" name="op" value="remove" />
      <button type="submit" disabled={pending} className="font-mono text-[0.6875rem] tracking-[0.06em] text-bad uppercase underline-offset-4 hover:underline">
        {pending ? "Removing…" : "Remove"}
      </button>
      <FormError message={state.error} />
      <FormSuccess message={state.ok} />
    </form>
  );
}
