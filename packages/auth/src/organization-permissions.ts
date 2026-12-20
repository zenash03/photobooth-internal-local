import type { OrganizationMemberRole } from "@memori-abadi/database";

export const OrganizationPermission = {
  VIEW_ORGANIZATION: "view_organization",
  VIEW_MEMBERS: "view_members",
  MANAGE_SETTINGS: "manage_settings",
  MANAGE_MEMBERS: "manage_members",
  TRANSFER_OWNERSHIP: "transfer_ownership",
} as const;

export type OrganizationPermission =
  (typeof OrganizationPermission)[keyof typeof OrganizationPermission];

const ROLE_PERMISSIONS: Record<
  OrganizationMemberRole,
  ReadonlySet<OrganizationPermission>
> = {
  OWNER: new Set([
    OrganizationPermission.VIEW_ORGANIZATION,
    OrganizationPermission.VIEW_MEMBERS,
    OrganizationPermission.MANAGE_SETTINGS,
    OrganizationPermission.MANAGE_MEMBERS,
    OrganizationPermission.TRANSFER_OWNERSHIP,
  ]),
  ADMIN: new Set([
    OrganizationPermission.VIEW_ORGANIZATION,
    OrganizationPermission.VIEW_MEMBERS,
    OrganizationPermission.MANAGE_SETTINGS,
    OrganizationPermission.MANAGE_MEMBERS,
  ]),
  OPERATOR: new Set([
    OrganizationPermission.VIEW_ORGANIZATION,
    OrganizationPermission.VIEW_MEMBERS,
  ]),
  VIEWER: new Set([
    OrganizationPermission.VIEW_ORGANIZATION,
    OrganizationPermission.VIEW_MEMBERS,
  ]),
};

export function hasOrganizationPermission(
  role: OrganizationMemberRole,
  permission: OrganizationPermission,
): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function canManageOrganizationSettings(
  role: OrganizationMemberRole,
): boolean {
  return hasOrganizationPermission(role, OrganizationPermission.MANAGE_SETTINGS);
}

export function canManageOrganizationMembers(
  role: OrganizationMemberRole,
): boolean {
  return hasOrganizationPermission(role, OrganizationPermission.MANAGE_MEMBERS);
}

export function canTransferOwnership(role: OrganizationMemberRole): boolean {
  return hasOrganizationPermission(
    role,
    OrganizationPermission.TRANSFER_OWNERSHIP,
  );
}

export function canAssignMemberRole(input: {
  actorRole: OrganizationMemberRole;
  targetRole: OrganizationMemberRole;
  nextRole: OrganizationMemberRole;
}): boolean {
  if (!canManageOrganizationMembers(input.actorRole)) {
    return false;
  }

  const touchesOwner =
    input.targetRole === "OWNER" || input.nextRole === "OWNER";
  if (touchesOwner) {
    return canTransferOwnership(input.actorRole);
  }

  return true;
}

export function canRemoveMember(input: {
  actorRole: OrganizationMemberRole;
  targetRole: OrganizationMemberRole;
}): boolean {
  if (!canManageOrganizationMembers(input.actorRole)) {
    return false;
  }

  if (input.targetRole === "OWNER") {
    return canTransferOwnership(input.actorRole);
  }

  return true;
}
