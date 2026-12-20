import { getPrisma } from "@memori-abadi/database";
import type { OrganizationMemberRole } from "@memori-abadi/database";
import { MEMORIABADI_ORGANIZATION_SLUG } from "./constants";
import { isValidEmail, normalizeEmail } from "./email";
import { createCredentialsUser } from "./users";

const PROVISIONABLE_ROLES = ["ADMIN", "OPERATOR", "VIEWER"] as const;

export type ProvisionableRole = (typeof PROVISIONABLE_ROLES)[number];

export type ProvisionAccountResult =
  | {
      ok: true;
      user: { id: string; email: string; name: string | null };
      membership: { role: OrganizationMemberRole };
      userCreated: boolean;
      membershipCreated: boolean;
    }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_password"
        | "invalid_role"
        | "organization_missing"
        | "owner_role_forbidden";
      passwordError?: string;
    };

function parseRole(value: unknown): ProvisionableRole | null {
  if (typeof value !== "string") {
    return "VIEWER";
  }
  const role = value.trim().toUpperCase();
  if (role === "OWNER") {
    return null;
  }
  if (PROVISIONABLE_ROLES.includes(role as ProvisionableRole)) {
    return role as ProvisionableRole;
  }
  if (role.length === 0) {
    return "VIEWER";
  }
  return null;
}

export async function provisionOrganizationAccount(input: {
  email: unknown;
  password: unknown;
  name?: unknown;
  role?: unknown;
}): Promise<ProvisionAccountResult> {
  const email =
    typeof input.email === "string" ? normalizeEmail(input.email) : "";
  if (!isValidEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }

  const role = parseRole(input.role);
  if (!role) {
    return { ok: false, error: "owner_role_forbidden" };
  }

  const organization = await getPrisma().organization.findUnique({
    where: { slug: MEMORIABADI_ORGANIZATION_SLUG },
    select: { id: true },
  });
  if (!organization) {
    return { ok: false, error: "organization_missing" };
  }

  const created = await createCredentialsUser({
    email,
    password: input.password,
    name: input.name,
  });
  if (!created.ok) {
    if (created.error === "email_taken") {
      return { ok: false, error: "invalid_email" };
    }
    if (created.error === "invalid_password") {
      return created.passwordError
        ? {
            ok: false,
            error: "invalid_password",
            passwordError: created.passwordError,
          }
        : { ok: false, error: "invalid_password" };
    }
    return { ok: false, error: "invalid_email" };
  }

  const existingMembership = await getPrisma().organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: created.user.id,
        organizationId: organization.id,
      },
    },
    select: { role: true },
  });

  if (existingMembership) {
    return {
      ok: true,
      user: created.user,
      membership: { role: existingMembership.role },
      userCreated: created.created,
      membershipCreated: false,
    };
  }

  const membership = await getPrisma().organizationMember.create({
    data: {
      userId: created.user.id,
      organizationId: organization.id,
      role,
    },
    select: { role: true },
  });

  return {
    ok: true,
    user: created.user,
    membership,
    userCreated: created.created,
    membershipCreated: true,
  };
}
