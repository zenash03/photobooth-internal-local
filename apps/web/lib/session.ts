import {
  OrganizationAccessError,
  requireOrganizationPermission as verifyOrganizationPermission,
  requireOrganizationRole as verifyOrganizationRole,
  resolveOrganizationForUser,
  type OrganizationPermission,
} from "@memori-abadi/auth";
import type { OrganizationMemberRole } from "@memori-abadi/database";
import { auth } from "@/auth";
import { notFound, redirect } from "next/navigation";

export async function getCurrentSession() {
  return auth();
}

export async function requireUser() {
  const session = await getCurrentSession();
  const userId = session?.user?.id;
  if (!userId) {
    redirect("/login");
  }

  return {
    user: {
      id: userId,
      email: session.user.email,
      name: session.user.name ?? null,
      image: session.user.image ?? null,
    },
  };
}

function denyOrganizationAccess(error: unknown): never {
  if (error instanceof OrganizationAccessError) {
    notFound();
  }
  throw error;
}

export async function getResolvedOrganization() {
  const { user } = await requireUser();
  try {
    const context = await resolveOrganizationForUser(user.id);
    return { ok: true as const, user, ...context };
  } catch (error) {
    if (error instanceof OrganizationAccessError) {
      return { ok: false as const, user, error: error.code };
    }
    throw error;
  }
}

export async function requireResolvedOrganization() {
  const resolved = await getResolvedOrganization();
  if (!resolved.ok) {
    notFound();
  }
  return resolved;
}

export async function requireOrganizationMembership(organizationId: string) {
  const { user, membership, organization } = await requireResolvedOrganization();
  if (membership.organizationId !== organizationId) {
    notFound();
  }
  return { user, membership, organization };
}

export async function requireOrganizationPermission(
  organizationId: string,
  permission: OrganizationPermission,
) {
  const { user } = await requireUser();
  try {
    await resolveOrganizationForUser(user.id);
    const context = await verifyOrganizationPermission(
      user.id,
      organizationId,
      permission,
    );
    return { user, ...context };
  } catch (error) {
    denyOrganizationAccess(error);
  }
}

export async function requireOrganizationRole(
  organizationId: string,
  roles: readonly OrganizationMemberRole[],
) {
  const { user } = await requireUser();
  try {
    await resolveOrganizationForUser(user.id);
    const context = await verifyOrganizationRole(user.id, organizationId, roles);
    return { user, ...context };
  } catch (error) {
    denyOrganizationAccess(error);
  }
}
