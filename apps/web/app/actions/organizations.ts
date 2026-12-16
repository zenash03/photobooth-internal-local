"use server";

import { requireUser } from "@/lib/session";

export type OrganizationFormState = {
  error?: string;
};

const DISABLED = {
  error: "Organization management is not available.",
} as const;

export async function createOrganizationAction(
  prev: OrganizationFormState,
  formData: FormData,
): Promise<OrganizationFormState> {
  void prev;
  void formData;
  await requireUser();
  return DISABLED;
}

export async function selectOrganizationAction(formData: FormData): Promise<void> {
  void formData;
  await requireUser();
}

export async function updateOrganizationSettingsAction(
  prev: OrganizationFormState,
  formData: FormData,
): Promise<OrganizationFormState> {
  void prev;
  void formData;
  await requireUser();
  return DISABLED;
}

export async function changeMemberRoleAction(
  prev: OrganizationFormState,
  formData: FormData,
): Promise<OrganizationFormState> {
  void prev;
  void formData;
  await requireUser();
  return DISABLED;
}

export async function removeMemberAction(
  prev: OrganizationFormState,
  formData: FormData,
): Promise<OrganizationFormState> {
  void prev;
  void formData;
  await requireUser();
  return DISABLED;
}
