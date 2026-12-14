"use client";

import { useActionState } from "react";
import { Button, Field, FormError, inputClass } from "@/components/ui";
import { createOwner, type CreateOwnerState } from "./actions";

const initial: CreateOwnerState = { error: null, created: null, values: {} };

export function CreateOwnerForm() {
  const [state, action, pending] = useActionState(createOwner, initial);
  return (
    <div className="space-y-4">
      {state.created ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-medium">Owner account created</p>
          <p className="mt-1 text-xs text-emerald-800">Send these sign-in details to the owner. The password is shown only once.</p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>Email</dt>
            <dd className="font-mono">{state.created.email}</dd>
            <dt>Password</dt>
            <dd className="font-mono" data-testid="new-owner-password">
              {state.created.password}
            </dd>
          </dl>
        </div>
      ) : null}
      <form action={action} key={JSON.stringify(state.values)} className="grid gap-4 sm:grid-cols-2">
        <Field label="Business name">
          <input name="organizationName" defaultValue={state.values["organizationName"]} required maxLength={120} className={inputClass} />
        </Field>
        <Field label="Phone (optional)">
          <input name="contactPhone" defaultValue={state.values["contactPhone"]} maxLength={40} className={inputClass} />
        </Field>
        <Field label="Owner name">
          <input name="ownerName" defaultValue={state.values["ownerName"]} required maxLength={120} className={inputClass} />
        </Field>
        <Field label="Owner email (used to sign in)">
          <input name="ownerEmail" defaultValue={state.values["ownerEmail"]} type="email" required className={inputClass} />
        </Field>
        <Field label="Midtrans account" hint="Where guest payments go. Used from the payments phase on.">
          <select name="paymentMode" defaultValue={state.values["paymentMode"] ?? "OWN"} className={inputClass}>
            <option value="OWN">Owner&apos;s own Midtrans account</option>
            <option value="CENTRAL">Our central Midtrans account</option>
          </select>
        </Field>
        <div className="sm:col-span-2">
          <FormError message={state.error} />
          <Button type="submit" disabled={pending} className="mt-2">
            {pending ? "Creating…" : "Create owner"}
          </Button>
        </div>
      </form>
    </div>
  );
}
