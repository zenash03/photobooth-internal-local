"use client";

import {
  changeMemberRoleAction,
  createOrganizationAction,
  removeMemberAction,
  selectOrganizationAction,
  updateOrganizationSettingsAction,
  type OrganizationFormState,
} from "@/app/actions/organizations";
import { useActionState } from "react";
import { buttonClass, inputClass } from "@/components/ui";

const inputClassName = inputClass;
const primaryButtonClassName = buttonClass("primary");
const secondaryButtonClassName = buttonClass("secondary", "min-h-8 px-3 py-1 text-xs");

function FormError({ error }: { error?: string | undefined }) {
  if (!error) {
    return null;
  }
  return (
    <p className="border-l-2 border-bad bg-bad-50 px-3 py-2 text-sm text-bad" role="alert">
      {error}
    </p>
  );
}

export function CreateOrganizationForm() {
  const [state, formAction, pending] = useActionState(
    createOrganizationAction,
    {} as OrganizationFormState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError error={state.error} />
      <label className="flex flex-col gap-1.5">
        <span className="label text-ink">Organization name</span>
        <input
          className={inputClassName}
          maxLength={100}
          name="name"
          required
          type="text"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label text-ink">Slug</span>
        <input
          className={inputClassName}
          maxLength={48}
          minLength={3}
          name="slug"
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          required
          type="text"
        />
      </label>
      <p className="text-xs text-muted">
        Lowercase letters, numbers, and hyphens. You become the owner.
      </p>
      <button className={primaryButtonClassName} disabled={pending} type="submit">
        {pending ? "Creating…" : "Create organization"}
      </button>
    </form>
  );
}

export function SelectOrganizationButton({
  organizationId,
  isActive,
}: {
  organizationId: string;
  isActive: boolean;
}) {
  if (isActive) {
    return (
      <span className="label text-ok">Active</span>
    );
  }

  return (
    <form action={selectOrganizationAction}>
      <input name="organizationId" type="hidden" value={organizationId} />
      <button className={secondaryButtonClassName} type="submit">
        Use organization
      </button>
    </form>
  );
}

export function UpdateOrganizationForm({
  organizationId,
  name,
  slug,
}: {
  organizationId: string;
  name: string;
  slug: string;
}) {
  const [state, formAction, pending] = useActionState(
    updateOrganizationSettingsAction,
    {} as OrganizationFormState,
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormError error={state.error} />
      <input name="organizationId" type="hidden" value={organizationId} />
      <label className="flex flex-col gap-1.5">
        <span className="label text-ink">Organization name</span>
        <input
          className={inputClassName}
          defaultValue={name}
          maxLength={100}
          name="name"
          required
          type="text"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="label text-ink">Slug</span>
        <input
          className={inputClassName}
          defaultValue={slug}
          maxLength={48}
          minLength={3}
          name="slug"
          pattern="[a-z0-9]+(?:-[a-z0-9]+)*"
          required
          type="text"
        />
      </label>
      <button className={primaryButtonClassName} disabled={pending} type="submit">
        {pending ? "Saving…" : "Save settings"}
      </button>
    </form>
  );
}

export function MemberRoleForm({
  organizationId,
  memberId,
  role,
  allowOwnerRole,
}: {
  organizationId: string;
  memberId: string;
  role: string;
  allowOwnerRole: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    changeMemberRoleAction,
    {} as OrganizationFormState,
  );

  return (
    <form action={formAction} className="flex flex-wrap items-center gap-2">
      <FormError error={state.error} />
      <input name="organizationId" type="hidden" value={organizationId} />
      <input name="memberId" type="hidden" value={memberId} />
      <select
        className={`${inputClassName} w-auto`}
        defaultValue={role}
        name="role"
      >
        {allowOwnerRole ? <option value="OWNER">Owner</option> : null}
        <option value="ADMIN">Admin</option>
        <option value="OPERATOR">Operator</option>
        <option value="VIEWER">Viewer</option>
      </select>
      <button className={secondaryButtonClassName} disabled={pending} type="submit">
        {pending ? "Updating…" : "Update role"}
      </button>
    </form>
  );
}

export function RemoveMemberForm({
  organizationId,
  memberId,
}: {
  organizationId: string;
  memberId: string;
}) {
  const [state, formAction, pending] = useActionState(
    removeMemberAction,
    {} as OrganizationFormState,
  );

  return (
    <form action={formAction}>
      <FormError error={state.error} />
      <input name="organizationId" type="hidden" value={organizationId} />
      <input name="memberId" type="hidden" value={memberId} />
      <button className={secondaryButtonClassName} disabled={pending} type="submit">
        {pending ? "Removing…" : "Remove"}
      </button>
    </form>
  );
}
