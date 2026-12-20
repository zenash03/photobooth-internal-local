import { getPrisma } from "@memori-abadi/database";
import type { Organization, OrganizationMember } from "@memori-abadi/database";
import type { OrganizationMemberRole } from "@memori-abadi/database";
import {
  hasOrganizationPermission,
  type OrganizationPermission,
} from "./organization-permissions";

export class OrganizationAccessError extends Error {
  readonly code: "not_member" | "forbidden" | "ambiguous_membership";

  constructor(code: "not_member" | "forbidden" | "ambiguous_membership") {
    super(code);
    this.name = "OrganizationAccessError";
    this.code = code;
  }
}

export type OrganizationMembershipContext = {
  membership: OrganizationMember;
  organization: Organization;
};

export async function resolveOrganizationForUser(
  userId: string,
): Promise<OrganizationMembershipContext> {
  const memberships = await getPrisma().organizationMember.findMany({
    where: { userId },
    include: { organization: true },
  });

  if (memberships.length === 0) {
    throw new OrganizationAccessError("not_member");
  }

  if (memberships.length > 1) {
    throw new OrganizationAccessError("ambiguous_membership");
  }

  const membership = memberships[0];
  if (!membership) {
    throw new OrganizationAccessError("not_member");
  }

  return {
    membership,
    organization: membership.organization,
  };
}

export async function requireOrganizationMembership(
  userId: string,
  organizationId: string,
): Promise<OrganizationMembershipContext> {
  const membership = await getPrisma().organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId,
        organizationId,
      },
    },
    include: {
      organization: true,
    },
  });

  if (!membership) {
    throw new OrganizationAccessError("not_member");
  }

  return {
    membership,
    organization: membership.organization,
  };
}

export async function requireOrganizationPermission(
  userId: string,
  organizationId: string,
  permission: OrganizationPermission,
): Promise<OrganizationMembershipContext> {
  const context = await requireOrganizationMembership(userId, organizationId);
  if (!hasOrganizationPermission(context.membership.role, permission)) {
    throw new OrganizationAccessError("forbidden");
  }
  return context;
}

export async function requireOrganizationRole(
  userId: string,
  organizationId: string,
  roles: readonly OrganizationMemberRole[],
): Promise<OrganizationMembershipContext> {
  const context = await requireOrganizationMembership(userId, organizationId);
  if (!roles.includes(context.membership.role)) {
    throw new OrganizationAccessError("forbidden");
  }
  return context;
}
