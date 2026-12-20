import { getPrisma } from "@memori-abadi/database";
import {
  MEMORIABADI_ORGANIZATION_NAME,
  MEMORIABADI_ORGANIZATION_SLUG,
} from "./constants";
import { isValidEmail, normalizeEmail } from "./email";
import { createCredentialsUser } from "./users";

export type BootstrapResult =
  | {
      ok: true;
      organization: { id: string; name: string; slug: string };
      owner: { id: string; email: string };
      organizationCreated: boolean;
      ownerCreated: boolean;
      membershipCreated: boolean;
    }
  | {
      ok: false;
      error:
        | "invalid_owner_email"
        | "owner_password_required"
        | "invalid_password"
        | "email_taken";
      passwordError?: string;
    };

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "P2002"
  );
}

export async function bootstrapMemoriAbadiOrganization(input: {
  ownerEmail: unknown;
  ownerPassword?: unknown;
  ownerName?: unknown;
}): Promise<BootstrapResult> {
  const ownerEmail =
    typeof input.ownerEmail === "string"
      ? normalizeEmail(input.ownerEmail)
      : "";

  if (!isValidEmail(ownerEmail)) {
    return { ok: false, error: "invalid_owner_email" };
  }

  const prisma = getPrisma();
  const existingUser = await prisma.user.findUnique({
    where: { email: ownerEmail },
    select: { id: true, email: true },
  });

  let ownerCreated = false;
  let owner = existingUser;

  if (!owner) {
    const password =
      typeof input.ownerPassword === "string" ? input.ownerPassword : "";
    if (!password) {
      return { ok: false, error: "owner_password_required" };
    }

    const created = await createCredentialsUser({
      email: ownerEmail,
      password,
      name: input.ownerName,
    });
    if (!created.ok) {
      if (created.error === "invalid_password") {
        return created.passwordError
          ? {
              ok: false,
              error: "invalid_password",
              passwordError: created.passwordError,
            }
          : { ok: false, error: "invalid_password" };
      }
      if (created.error === "email_taken") {
        return { ok: false, error: "email_taken" };
      }
      return { ok: false, error: "invalid_owner_email" };
    }
    owner = { id: created.user.id, email: created.user.email };
    ownerCreated = created.created;
  }

  return prisma.$transaction(async (tx) => {
    let organization = await tx.organization.findUnique({
      where: { slug: MEMORIABADI_ORGANIZATION_SLUG },
      select: { id: true, name: true, slug: true },
    });
    let organizationCreated = false;

    if (!organization) {
      try {
        organization = await tx.organization.create({
          data: {
            name: MEMORIABADI_ORGANIZATION_NAME,
            slug: MEMORIABADI_ORGANIZATION_SLUG,
          },
          select: { id: true, name: true, slug: true },
        });
        organizationCreated = true;
      } catch (error) {
        if (!isUniqueConstraintError(error)) {
          throw error;
        }
        organization = await tx.organization.findUniqueOrThrow({
          where: { slug: MEMORIABADI_ORGANIZATION_SLUG },
          select: { id: true, name: true, slug: true },
        });
      }
    }

    const existingMembership = await tx.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: owner.id,
          organizationId: organization.id,
        },
      },
      select: { id: true, role: true },
    });

    let membershipCreated = false;
    if (!existingMembership) {
      await tx.organizationMember.create({
        data: {
          userId: owner.id,
          organizationId: organization.id,
          role: "OWNER",
        },
      });
      membershipCreated = true;
    }

    return {
      ok: true as const,
      organization,
      owner,
      organizationCreated,
      ownerCreated,
      membershipCreated,
    };
  });
}
