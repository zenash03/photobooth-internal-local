"use client";

import { useActionState } from "react";
import { Button, Field, FormError, FormSuccess, inputClass } from "@/components/ui";
import { inviteMember, type InviteFormState } from "./actions";
import { CopyInviteLink } from "./CopyInviteLink";

const initial: InviteFormState = { error: null, ok: null, values: {} };

export function InviteMemberForm({ slug, canInviteOwner }: { slug: string; canInviteOwner: boolean }) {
  const [state, action, pending] = useActionState(inviteMember.bind(null, slug), initial);

  return (
    <div>
      <form
        action={action}
        className="grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end"
      >
        <Field label="Email">
          <input
            name="email"
            type="email"
            required
            defaultValue={state.values["email"]}
            placeholder="crew@yourbusiness.com"
            className={inputClass}
          />
        </Field>
        <Field label="Role">
          <select name="role" defaultValue={state.values["role"] || "OPERATOR"} className={inputClass}>
            {canInviteOwner ? <option value="OWNER">Owner</option> : null}
            <option value="ADMIN">Admin</option>
            <option value="OPERATOR">Operator</option>
            <option value="VIEWER">Viewer</option>
          </select>
        </Field>
        <Button type="submit" disabled={pending}>
          {pending ? "Creating…" : "Invite member"}
        </Button>
        <div className="sm:col-span-3">
          <FormError message={state.error} />
          <FormSuccess message={state.ok} />
        </div>
      </form>
      {state.invitationUrl ? (
        <CopyInviteLink
          invitationUrl={state.invitationUrl}
          {...(state.expiresAt !== undefined ? { expiresAt: state.expiresAt } : {})}
        />
      ) : null}
    </div>
  );
}
