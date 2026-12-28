"use server";

import { createHash } from "node:crypto";
import {
  InvitationError,
  acceptOrganizationInvitation,
  createOrganizationInvitation,
  listPendingInvitations,
  previewInvitationByRawToken,
  regenerateOrganizationInvitation,
  revokeOrganizationInvitation,
  type InvitationPublicView,
} from "@memori-abadi/auth";
import type { OrganizationMemberRole } from "@memori-abadi/database";
import { AuthError } from "next-auth";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, signIn, signOut } from "@/auth";
import { audit } from "@/lib/server/audit";
import { publicAppBaseUrl } from "@/lib/server/gallery-email/public-url";
import { enforceRateLimit, rateLimitFormError } from "@/lib/server/rate-limit";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";

export type InviteFormState = {
  error: string | null;
  ok: string | null;
  values: Record<string, string>;
  /** Raw invitation URL — only present right after create/regenerate. Never reconstruct later. */
  invitationUrl?: string | null;
  expiresAt?: string | null;
};

const INVITE_ROLES = ["OWNER", "ADMIN", "OPERATOR", "VIEWER"] as const;

async function managerCtx(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return canManage(ctx.role) ? ctx : null;
}

const canGrant = (ctx: TenantContext, role: OrganizationMemberRole) =>
  role !== "OWNER" || ctx.role === "OWNER" || ctx.role === "PLATFORM";

function mapInviteError(err: unknown): string {
  if (err instanceof InvitationError) return err.message;
  if (err instanceof Error && err.message.includes("PUBLIC_BASE_URL")) {
    return "Invitations are unavailable until PUBLIC_BASE_URL is configured.";
  }
  return "Could not process the invitation.";
}

function clientIpFromHeaders(hdrs: Headers): string {
  const forwarded = hdrs.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  return (hdrs.get("x-real-ip")?.trim() || "unknown").slice(0, 128);
}

export async function inviteMember(slug: string, _prev: InviteFormState, formData: FormData): Promise<InviteFormState> {
  const values = {
    email: String(formData.get("email") ?? ""),
    role: String(formData.get("role") ?? ""),
  };
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can invite people.", ok: null, values };

  const limited = await enforceRateLimit({
    bucket: "org-invite",
    key: `invite:${ctx.viewer.id}:${ctx.tenant.id}`,
  });
  if (!limited.ok) {
    return { error: rateLimitFormError(limited.retryAfterSec), ok: null, values };
  }

  const parsed = z
    .object({
      email: z.string().trim().email("Enter an email address."),
      role: z.enum(INVITE_ROLES),
    })
    .safeParse(values);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input", ok: null, values };
  }
  if (!canGrant(ctx, parsed.data.role)) {
    return { error: "Only an owner can invite another owner.", ok: null, values };
  }

  try {
    const created = await createOrganizationInvitation({
      organizationId: ctx.tenant.id,
      actorUserId: ctx.viewer.id,
      actorRole: ctx.role === "PLATFORM" ? "PLATFORM" : ctx.role,
      email: parsed.data.email,
      role: parsed.data.role,
      publicBaseUrl: publicAppBaseUrl(),
    });
    await audit(ctx.viewer, {
      action: "member.invite",
      targetType: "OrganizationInvitation",
      targetId: created.invitation.id,
      organizationId: ctx.tenant.id,
      details: { email: created.invitation.email, role: created.invitation.role },
    });
    revalidatePath(`/t/${slug}/settings`);
    return {
      error: null,
      ok: `Invitation ready for ${created.invitation.email}. Copy the link and share it. Expires in 72 hours.`,
      values: {},
      invitationUrl: created.invitationUrl,
      expiresAt: created.invitation.expiresAt.toISOString(),
    };
  } catch (err) {
    return { error: mapInviteError(err), ok: null, values };
  }
}

export async function revokeInvitationAction(slug: string, invitationId: string): Promise<InviteFormState> {
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can revoke invitations.", ok: null, values: {} };
  try {
    await revokeOrganizationInvitation({
      organizationId: ctx.tenant.id,
      invitationId,
      actorRole: ctx.role === "PLATFORM" ? "PLATFORM" : ctx.role,
    });
    await audit(ctx.viewer, {
      action: "member.invite_revoke",
      targetType: "OrganizationInvitation",
      targetId: invitationId,
      organizationId: ctx.tenant.id,
    });
    revalidatePath(`/t/${slug}/settings`);
    return { error: null, ok: "Invitation revoked.", values: {} };
  } catch (err) {
    return { error: mapInviteError(err), ok: null, values: {} };
  }
}

export async function regenerateInvitationAction(
  slug: string,
  invitationId: string,
): Promise<InviteFormState> {
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can regenerate invitations.", ok: null, values: {} };
  try {
    const created = await regenerateOrganizationInvitation({
      organizationId: ctx.tenant.id,
      invitationId,
      actorUserId: ctx.viewer.id,
      actorRole: ctx.role === "PLATFORM" ? "PLATFORM" : ctx.role,
      publicBaseUrl: publicAppBaseUrl(),
    });
    await audit(ctx.viewer, {
      action: "member.invite_regenerate",
      targetType: "OrganizationInvitation",
      targetId: created.invitation.id,
      organizationId: ctx.tenant.id,
      details: { email: created.invitation.email },
    });
    revalidatePath(`/t/${slug}/settings`);
    return {
      error: null,
      ok: "New invitation link created. The previous link no longer works.",
      values: {},
      invitationUrl: created.invitationUrl,
      expiresAt: created.invitation.expiresAt.toISOString(),
    };
  } catch (err) {
    return { error: mapInviteError(err), ok: null, values: {} };
  }
}

export async function loadPendingInvitations(slug: string) {
  const ctx = await managerCtx(slug);
  if (!ctx) return [];
  return listPendingInvitations(ctx.tenant.id);
}

export type AcceptFormState = {
  error: string | null;
  ok: string | null;
  values: Record<string, string>;
};

export async function peekInvitation(token: string): Promise<
  { ok: true; invitation: InvitationPublicView } | { ok: false; error: string }
> {
  try {
    const invitation = await previewInvitationByRawToken(token);
    return { ok: true, invitation };
  } catch (err) {
    return { ok: false, error: mapInviteError(err) };
  }
}

/** Sign out and return to the same invitation link (email mismatch recovery). */
export async function signOutToInvitation(formData: FormData): Promise<void> {
  const token = String(formData.get("token") ?? "").trim();
  const redirectTo = token
    ? `/invitations/accept?token=${encodeURIComponent(token)}`
    : "/login";
  await signOut({ redirectTo });
}

export async function acceptInvitationAction(
  _prev: AcceptFormState,
  formData: FormData,
): Promise<AcceptFormState> {
  const token = String(formData.get("token") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const name = String(formData.get("name") ?? "");
  const values = { name };

  if (!token) return { error: "Missing invitation token.", ok: null, values };

  const hdrs = await headers();
  const limited = await enforceRateLimit({
    bucket: "org-invite-accept",
    key: `accept:${createHash("sha256").update(token).digest("hex").slice(0, 24)}:${clientIpFromHeaders(hdrs)}`,
  });
  if (!limited.ok) {
    return { error: rateLimitFormError(limited.retryAfterSec), ok: null, values };
  }

  const session = await auth();
  try {
    const result = await acceptOrganizationInvitation({
      rawToken: token,
      sessionUserId: session?.user?.id ?? null,
      password: session?.user?.id ? undefined : password,
      name: session?.user?.id ? undefined : name,
    });

    if (result.createdUser) {
      try {
        await signIn("credentials", {
          email: result.email,
          password,
          redirectTo: `/t/${result.organizationSlug}`,
        });
      } catch (error) {
        if (error instanceof AuthError) {
          redirect(`/login?callbackUrl=${encodeURIComponent(`/t/${result.organizationSlug}`)}`);
        }
        throw error;
      }
    }

    redirect(`/t/${result.organizationSlug}`);
  } catch (err) {
    if (err instanceof InvitationError && err.code === "sign_in_required") {
      const callback = `/invitations/accept?token=${encodeURIComponent(token)}`;
      redirect(`/login?callbackUrl=${encodeURIComponent(callback)}`);
    }
    // next/navigation redirect() throws a special error — let it through.
    if (typeof err === "object" && err && "digest" in err) throw err;
    return { error: mapInviteError(err), ok: null, values };
  }
}
