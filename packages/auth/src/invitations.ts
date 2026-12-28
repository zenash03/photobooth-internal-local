import { randomUUID } from "node:crypto";
import {
  getPrisma,
  type OrganizationInvitation,
  type OrganizationMemberRole,
} from "@memori-abadi/database";
import { hashPassword, randomToken, sha256 } from "@memori-abadi/security";
import { isValidEmail, normalizeEmail } from "./email";
import {
  canManageOrganizationMembers,
  canTransferOwnership,
} from "./organization-permissions";
import { validatePasswordPolicy } from "./password-policy";

export const INVITATION_TTL_MS = 72 * 60 * 60 * 1000;

export type InvitationErrorCode =
  | "unauthorized"
  | "forbidden"
  | "invalid_email"
  | "invalid_role"
  | "already_member"
  | "not_found"
  | "expired"
  | "revoked"
  | "accepted"
  | "email_mismatch"
  | "invalid_password"
  | "sign_in_required"
  | "conflict";

export class InvitationError extends Error {
  readonly code: InvitationErrorCode;
  constructor(code: InvitationErrorCode, message: string) {
    super(message);
    this.name = "InvitationError";
    this.code = code;
  }
}

export type InvitationPublicView = {
  id: string;
  email: string;
  role: OrganizationMemberRole;
  organizationName: string;
  organizationSlug: string;
  expiresAt: string;
  status: "pending" | "expired" | "revoked" | "accepted";
};

export type CreatedInvitation = {
  invitation: OrganizationInvitation;
  /** Raw one-time URL. Return once; never log. */
  invitationUrl: string;
  rawToken: string;
};

function hashInviteToken(rawToken: string): string {
  return sha256(rawToken.trim());
}

function assertInvitableRole(actorRole: OrganizationMemberRole | "PLATFORM", role: OrganizationMemberRole): void {
  if (role === "OWNER") {
    if (actorRole !== "OWNER" && actorRole !== "PLATFORM") {
      throw new InvitationError("forbidden", "Only an owner can invite another owner.");
    }
  }
}

function isPending(inv: Pick<OrganizationInvitation, "acceptedAt" | "revokedAt" | "expiresAt">, now: Date): boolean {
  if (inv.acceptedAt || inv.revokedAt) return false;
  return inv.expiresAt.getTime() > now.getTime();
}

export function invitationStatus(
  inv: Pick<OrganizationInvitation, "acceptedAt" | "revokedAt" | "expiresAt">,
  now = new Date(),
): InvitationPublicView["status"] {
  if (inv.acceptedAt) return "accepted";
  if (inv.revokedAt) return "revoked";
  if (inv.expiresAt.getTime() <= now.getTime()) return "expired";
  return "pending";
}

export function buildInvitationUrl(rawToken: string, baseUrl: string): string {
  const origin = new URL(baseUrl).origin;
  const url = new URL("/invitations/accept", origin);
  url.searchParams.set("token", rawToken);
  return url.toString();
}

/**
 * Create (or rotate) a pending invitation. Organization comes from the actor's membership —
 * never from untrusted client organizationId alone.
 */
export async function createOrganizationInvitation(input: {
  organizationId: string;
  actorUserId: string;
  actorRole: OrganizationMemberRole | "PLATFORM";
  email: string;
  role: OrganizationMemberRole;
  /** Absolute trusted origin or PUBLIC_BASE_URL value. */
  publicBaseUrl: string;
  now?: Date;
}): Promise<CreatedInvitation> {
  const now = input.now ?? new Date();
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) {
    throw new InvitationError("invalid_email", "Enter a valid email address.");
  }
  if (!canManageOrganizationMembers(input.actorRole === "PLATFORM" ? "OWNER" : input.actorRole)) {
    throw new InvitationError("forbidden", "Only owners and admins can invite members.");
  }
  assertInvitableRole(input.actorRole, input.role);

  const db = getPrisma();
  const existingUser = await db.user.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    const membership = await db.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: existingUser.id,
          organizationId: input.organizationId,
        },
      },
      select: { id: true },
    });
    if (membership) {
      throw new InvitationError("already_member", "This person is already a member.");
    }
  }

  const rawToken = randomToken(32);
  const tokenHash = hashInviteToken(rawToken);
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  const invitation = await db.$transaction(async (tx) => {
    await tx.organizationInvitation.updateMany({
      where: {
        organizationId: input.organizationId,
        email,
        acceptedAt: null,
        revokedAt: null,
      },
      data: { revokedAt: now },
    });

    return tx.organizationInvitation.create({
      data: {
        id: randomUUID(),
        organizationId: input.organizationId,
        email,
        role: input.role,
        tokenHash,
        invitedById: input.actorUserId,
        expiresAt,
      },
    });
  });

  const invitationUrl = buildInvitationUrl(rawToken, input.publicBaseUrl);
  return { invitation, invitationUrl, rawToken };
}

export async function revokeOrganizationInvitation(input: {
  organizationId: string;
  invitationId: string;
  actorRole: OrganizationMemberRole | "PLATFORM";
  now?: Date;
}): Promise<OrganizationInvitation> {
  if (!canManageOrganizationMembers(input.actorRole === "PLATFORM" ? "OWNER" : input.actorRole)) {
    throw new InvitationError("forbidden", "Only owners and admins can revoke invitations.");
  }
  const now = input.now ?? new Date();
  const db = getPrisma();
  const inv = await db.organizationInvitation.findFirst({
    where: { id: input.invitationId, organizationId: input.organizationId },
  });
  if (!inv) throw new InvitationError("not_found", "Invitation not found.");
  if (inv.acceptedAt) throw new InvitationError("accepted", "This invitation was already accepted.");
  if (inv.revokedAt) return inv;
  return db.organizationInvitation.update({
    where: { id: inv.id },
    data: { revokedAt: now },
  });
}

/** Resend = revoke pending + create a new token for the same email/role. */
export async function regenerateOrganizationInvitation(input: {
  organizationId: string;
  invitationId: string;
  actorUserId: string;
  actorRole: OrganizationMemberRole | "PLATFORM";
  publicBaseUrl: string;
  now?: Date;
}): Promise<CreatedInvitation> {
  const db = getPrisma();
  const inv = await db.organizationInvitation.findFirst({
    where: { id: input.invitationId, organizationId: input.organizationId },
  });
  if (!inv) throw new InvitationError("not_found", "Invitation not found.");
  if (inv.acceptedAt) throw new InvitationError("accepted", "This invitation was already accepted.");
  return createOrganizationInvitation({
    organizationId: input.organizationId,
    actorUserId: input.actorUserId,
    actorRole: input.actorRole,
    email: inv.email,
    role: inv.role,
    publicBaseUrl: input.publicBaseUrl,
    ...(input.now !== undefined ? { now: input.now } : {}),
  });
}

export async function listPendingInvitations(organizationId: string, now = new Date()) {
  return getPrisma().organizationInvitation.findMany({
    where: {
      organizationId,
      acceptedAt: null,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      expiresAt: true,
      createdAt: true,
      invitedBy: { select: { email: true, name: true } },
    },
  });
}

export async function previewInvitationByRawToken(
  rawToken: string,
  now = new Date(),
): Promise<InvitationPublicView> {
  const token = rawToken.trim();
  if (token.length < 32 || token.length > 256) {
    throw new InvitationError("not_found", "This invitation link is not valid.");
  }
  const inv = await getPrisma().organizationInvitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { organization: { select: { name: true, slug: true } } },
  });
  if (!inv) throw new InvitationError("not_found", "This invitation link is not valid.");
  const status = invitationStatus(inv, now);
  if (status === "expired") throw new InvitationError("expired", "This invitation has expired.");
  if (status === "revoked") throw new InvitationError("revoked", "This invitation was revoked.");
  if (status === "accepted") throw new InvitationError("accepted", "This invitation was already accepted.");
  return {
    id: inv.id,
    email: inv.email,
    role: inv.role,
    organizationName: inv.organization.name,
    organizationSlug: inv.organization.slug,
    expiresAt: inv.expiresAt.toISOString(),
    status,
  };
}

export type AcceptInvitationResult = {
  organizationSlug: string;
  userId: string;
  email: string;
  createdUser: boolean;
};

/**
 * Accept a pending invitation.
 * - Signed-in user: session email must match invitation email.
 * - New user: create credentials account (email fixed to invitation) + membership.
 * - Existing account without session: sign_in_required.
 */
export async function acceptOrganizationInvitation(input: {
  rawToken: string;
  /** When set, must match invitation email. */
  sessionUserId?: string | null;
  /** Password + optional name for first-time activation. */
  password?: string;
  name?: string;
  now?: Date;
}): Promise<AcceptInvitationResult> {
  const now = input.now ?? new Date();
  const token = input.rawToken.trim();
  if (token.length < 32 || token.length > 256) {
    throw new InvitationError("not_found", "This invitation link is not valid.");
  }

  const db = getPrisma();
  const inv = await db.organizationInvitation.findUnique({
    where: { tokenHash: hashInviteToken(token) },
    include: { organization: { select: { id: true, slug: true } } },
  });
  if (!inv) throw new InvitationError("not_found", "This invitation link is not valid.");
  const status = invitationStatus(inv, now);
  if (status === "expired") throw new InvitationError("expired", "This invitation has expired.");
  if (status === "revoked") throw new InvitationError("revoked", "This invitation was revoked.");
  if (status === "accepted") throw new InvitationError("accepted", "This invitation was already accepted.");

  let userId: string;
  let createdUser = false;

  if (input.sessionUserId) {
    const sessionUser = await db.user.findUnique({
      where: { id: input.sessionUserId },
      select: { id: true, email: true },
    });
    if (!sessionUser) throw new InvitationError("unauthorized", "Sign in again to continue.");
    if (normalizeEmail(sessionUser.email) !== inv.email) {
      throw new InvitationError(
        "email_mismatch",
        `Sign in as ${inv.email} to accept this invitation.`,
      );
    }
    userId = sessionUser.id;
  } else {
    const existing = await db.user.findUnique({
      where: { email: inv.email },
      select: { id: true },
    });
    if (existing) {
      throw new InvitationError(
        "sign_in_required",
        "An account with this email already exists. Sign in, then open the invitation link again.",
      );
    }
    const password = typeof input.password === "string" ? input.password : "";
    const passwordError = validatePasswordPolicy(password);
    if (passwordError) {
      const messages = {
        too_short: "Password must be at least 8 characters.",
        too_long: "Password is too long.",
        missing_letter: "Password must include a letter.",
        missing_number: "Password must include a number.",
      } as const;
      throw new InvitationError("invalid_password", messages[passwordError]);
    }
    const nameValue = typeof input.name === "string" ? input.name.trim().slice(0, 100) : "";
    const passwordHash = await hashPassword(password);
    const created = await db.user.create({
      data: {
        email: inv.email,
        name: nameValue || null,
        passwordHash,
        emailVerified: now,
      },
      select: { id: true },
    });
    userId = created.id;
    createdUser = true;
  }

  try {
    await db.$transaction(async (tx) => {
      const claimed = await tx.organizationInvitation.updateMany({
        where: {
          id: inv.id,
          acceptedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          acceptedAt: now,
          acceptedById: userId,
        },
      });
      if (claimed.count !== 1) {
        throw new InvitationError("conflict", "This invitation is no longer available.");
      }

      const existingMembership = await tx.organizationMember.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: inv.organizationId,
          },
        },
      });
      if (!existingMembership) {
        await tx.organizationMember.create({
          data: {
            userId,
            organizationId: inv.organizationId,
            role: inv.role,
          },
        });
      }

      if (!createdUser) {
        await tx.user.update({
          where: { id: userId },
          data: { emailVerified: now },
        });
      }
    });
  } catch (err) {
    if (err instanceof InvitationError) throw err;
    if (createdUser) {
      // Best-effort cleanup if membership failed after user create.
      await db.user.delete({ where: { id: userId } }).catch(() => null);
    }
    throw err;
  }

  return {
    organizationSlug: inv.organization.slug,
    userId,
    email: inv.email,
    createdUser,
  };
}

/** PLATFORM actors are treated as OWNER for permission checks that need a concrete role. */
export function actorCanInviteAs(
  actorRole: OrganizationMemberRole | "PLATFORM",
  targetRole: OrganizationMemberRole,
): boolean {
  if (actorRole === "PLATFORM") return true;
  if (!canManageOrganizationMembers(actorRole)) return false;
  if (targetRole === "OWNER") return canTransferOwnership(actorRole);
  return true;
}
