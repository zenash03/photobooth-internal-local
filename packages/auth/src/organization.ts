import { getPrisma } from "@memori-abadi/database";
import type { OrganizationMemberRole } from "@memori-abadi/database";
import {
  OrganizationAccessError,
  requireOrganizationMembership,
  requireOrganizationPermission,
} from "./organization-access";
import {
  OrganizationPermission,
  canAssignMemberRole,
  canRemoveMember,
} from "./organization-permissions";

export type OrganizationSummary = {
  id: string;
  name: string;
  slug: string;
  createdAt: Date;
  updatedAt: Date;
  role: OrganizationMemberRole;
};

export type OrganizationMemberView = {
  id: string;
  userId: string;
  organizationId: string;
  role: OrganizationMemberRole;
  createdAt: Date;
  user: {
    id: string;
    email: string;
    name: string | null;
  };
};

export type OrganizationMutationError =
  | "invalid_name"
  | "invalid_slug"
  | "slug_taken"
  | "not_member"
  | "forbidden"
  | "not_found"
  | "last_owner"
  | "disabled";

const NAME_MAX_LENGTH = 100;
const SLUG_MIN_LENGTH = 3;
const SLUG_MAX_LENGTH = 48;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export function normalizeOrganizationName(value: unknown): string | null {
  const name = readString(value).trim();
  if (name.length < 1 || name.length > NAME_MAX_LENGTH) {
    return null;
  }
  return name;
}

export function normalizeOrganizationSlug(value: unknown): string | null {
  const slug = readString(value).trim().toLowerCase();
  if (
    slug.length < SLUG_MIN_LENGTH ||
    slug.length > SLUG_MAX_LENGTH ||
    !SLUG_PATTERN.test(slug)
  ) {
    return null;
  }
  return slug;
}

function toAccessError(
  error: unknown,
): Extract<OrganizationMutationError, "not_member" | "forbidden"> | null {
  if (!(error instanceof OrganizationAccessError)) {
    return null;
  }
  if (error.code === "not_member" || error.code === "forbidden") {
    return error.code;
  }
  return null;
}

async function countOwners(organizationId: string): Promise<number> {
  return getPrisma().organizationMember.count({
    where: { organizationId, role: "OWNER" },
  });
}

export async function createOrganization(_input: {
  actorUserId: string;
  name: unknown;
  slug: unknown;
}): Promise<{ ok: false; error: "disabled" }> {
  return { ok: false, error: "disabled" };
}

export async function listOrganizationsForUser(
  userId: string,
): Promise<OrganizationSummary[]> {
  const memberships = await getPrisma().organizationMember.findMany({
    where: { userId },
    include: { organization: true },
    orderBy: { organization: { name: "asc" } },
  });

  return memberships.map((membership) => ({
    id: membership.organization.id,
    name: membership.organization.name,
    slug: membership.organization.slug,
    createdAt: membership.organization.createdAt,
    updatedAt: membership.organization.updatedAt,
    role: membership.role,
  }));
}

export async function getOrganizationForUser(
  userId: string,
  organizationId: string,
): Promise<
  | { ok: true; organization: OrganizationSummary }
  | { ok: false; error: "not_member" }
> {
  try {
    const context = await requireOrganizationMembership(userId, organizationId);
    return {
      ok: true,
      organization: {
        id: context.organization.id,
        name: context.organization.name,
        slug: context.organization.slug,
        createdAt: context.organization.createdAt,
        updatedAt: context.organization.updatedAt,
        role: context.membership.role,
      },
    };
  } catch (error) {
    const accessError = toAccessError(error);
    if (accessError === "not_member") {
      return { ok: false, error: "not_member" };
    }
    throw error;
  }
}

export async function listOrganizationMembers(
  userId: string,
  organizationId: string,
): Promise<
  | { ok: true; members: OrganizationMemberView[] }
  | { ok: false; error: "not_member" | "forbidden" }
> {
  try {
    await requireOrganizationPermission(
      userId,
      organizationId,
      OrganizationPermission.VIEW_MEMBERS,
    );
  } catch (error) {
    const accessError = toAccessError(error);
    if (accessError) {
      return { ok: false, error: accessError };
    }
    throw error;
  }

  const members = await getPrisma().organizationMember.findMany({
    where: { organizationId },
    include: {
      user: {
        select: { id: true, email: true, name: true },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  return {
    ok: true,
    members: members.map((member) => ({
      id: member.id,
      userId: member.userId,
      organizationId: member.organizationId,
      role: member.role,
      createdAt: member.createdAt,
      user: member.user,
    })),
  };
}

export async function updateOrganizationSettings(input: {
  actorUserId: string;
  organizationId: string;
  name: unknown;
  slug: unknown;
}): Promise<
  | { ok: true; organization: OrganizationSummary }
  | {
      ok: false;
      error: Extract<
        OrganizationMutationError,
        "invalid_name" | "invalid_slug" | "slug_taken" | "not_member" | "forbidden"
      >;
    }
> {
  const name = normalizeOrganizationName(input.name);
  if (!name) {
    return { ok: false, error: "invalid_name" };
  }

  const slug = normalizeOrganizationSlug(input.slug);
  if (!slug) {
    return { ok: false, error: "invalid_slug" };
  }

  try {
    await requireOrganizationPermission(
      input.actorUserId,
      input.organizationId,
      OrganizationPermission.MANAGE_SETTINGS,
    );
  } catch (error) {
    const accessError = toAccessError(error);
    if (accessError) {
      return { ok: false, error: accessError };
    }
    throw error;
  }

  try {
    const organization = await getPrisma().organization.update({
      where: { id: input.organizationId },
      data: { name, slug },
    });

    const membership = await getPrisma().organizationMember.findUniqueOrThrow({
      where: {
        userId_organizationId: {
          userId: input.actorUserId,
          organizationId: input.organizationId,
        },
      },
    });

    return {
      ok: true,
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdAt: organization.createdAt,
        updatedAt: organization.updatedAt,
        role: membership.role,
      },
    };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { ok: false, error: "slug_taken" };
    }
    throw error;
  }
}

const MEMBER_ROLES = ["OWNER", "ADMIN", "OPERATOR", "VIEWER"] as const;

function parseMemberRole(value: unknown): OrganizationMemberRole | null {
  if (typeof value !== "string") {
    return null;
  }
  return MEMBER_ROLES.includes(value as OrganizationMemberRole)
    ? (value as OrganizationMemberRole)
    : null;
}

export async function changeOrganizationMemberRole(input: {
  actorUserId: string;
  organizationId: string;
  memberId: string;
  role: unknown;
}): Promise<
  | { ok: true; member: OrganizationMemberView }
  | {
      ok: false;
      error: Extract<
        OrganizationMutationError,
        "not_member" | "forbidden" | "not_found" | "last_owner"
      >;
    }
> {
  const nextRole = parseMemberRole(input.role);
  if (!nextRole) {
    return { ok: false, error: "forbidden" };
  }

  let actorRole: OrganizationMemberRole;
  try {
    const context = await requireOrganizationPermission(
      input.actorUserId,
      input.organizationId,
      OrganizationPermission.MANAGE_MEMBERS,
    );
    actorRole = context.membership.role;
  } catch (error) {
    const accessError = toAccessError(error);
    if (accessError) {
      return { ok: false, error: accessError };
    }
    throw error;
  }

  const target = await getPrisma().organizationMember.findFirst({
    where: {
      id: input.memberId,
      organizationId: input.organizationId,
    },
    include: {
      user: {
        select: { id: true, email: true, name: true },
      },
    },
  });

  if (!target) {
    return { ok: false, error: "not_found" };
  }

  if (
    !canAssignMemberRole({
      actorRole,
      targetRole: target.role,
      nextRole,
    })
  ) {
    return { ok: false, error: "forbidden" };
  }

  if (target.role === "OWNER" && nextRole !== "OWNER") {
    const owners = await countOwners(input.organizationId);
    if (owners <= 1) {
      return { ok: false, error: "last_owner" };
    }
  }

  const updated = await getPrisma().organizationMember.update({
    where: { id: target.id },
    data: { role: nextRole },
    include: {
      user: {
        select: { id: true, email: true, name: true },
      },
    },
  });

  return {
    ok: true,
    member: {
      id: updated.id,
      userId: updated.userId,
      organizationId: updated.organizationId,
      role: updated.role,
      createdAt: updated.createdAt,
      user: updated.user,
    },
  };
}

export async function removeOrganizationMember(input: {
  actorUserId: string;
  organizationId: string;
  memberId: string;
}): Promise<
  | { ok: true }
  | {
      ok: false;
      error: Extract<
        OrganizationMutationError,
        "not_member" | "forbidden" | "not_found" | "last_owner"
      >;
    }
> {
  let actorRole: OrganizationMemberRole;
  try {
    const context = await requireOrganizationPermission(
      input.actorUserId,
      input.organizationId,
      OrganizationPermission.MANAGE_MEMBERS,
    );
    actorRole = context.membership.role;
  } catch (error) {
    const accessError = toAccessError(error);
    if (accessError) {
      return { ok: false, error: accessError };
    }
    throw error;
  }

  const target = await getPrisma().organizationMember.findFirst({
    where: {
      id: input.memberId,
      organizationId: input.organizationId,
    },
  });

  if (!target) {
    return { ok: false, error: "not_found" };
  }

  if (
    !canRemoveMember({
      actorRole,
      targetRole: target.role,
    })
  ) {
    return { ok: false, error: "forbidden" };
  }

  if (target.role === "OWNER") {
    const owners = await countOwners(input.organizationId);
    if (owners <= 1) {
      return { ok: false, error: "last_owner" };
    }
  }

  await getPrisma().organizationMember.delete({
    where: { id: target.id },
  });

  return { ok: true };
}
