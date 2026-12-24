"use server";

import { revalidatePath } from "next/cache";
import { getPrisma, type OrganizationMemberRole } from "@memori-abadi/database";
import { decryptSecret, encryptSecret } from "@memori-abadi/security";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import {
  checkServerKey,
  normalizeMidtransSignatureSecret,
  PaymentNotConfiguredError,
  secretsKey,
  signatureRotationExpiry,
} from "@/lib/server/payments/midtrans";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";

export type FormState = { error: string | null; ok: string | null; values: Record<string, string> };

async function managerCtx(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return canManage(ctx.role) ? ctx : null;
}

const businessInput = z.object({
  name: z.string().trim().min(2, "Enter your business name.").max(80),
  contactPhone: z.string().trim().max(30),
});

export async function saveBusiness(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = { name: String(formData.get("name") ?? ""), contactPhone: String(formData.get("contactPhone") ?? "") };
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can change settings.", ok: null, values };
  const parsed = businessInput.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", ok: null, values };
  await getPrisma().organization.update({
    where: { id: ctx.tenant.id },
    data: { name: parsed.data.name, contactPhone: parsed.data.contactPhone || null },
  });
  await audit(ctx.viewer, { action: "tenant.update", targetType: "Organization", targetId: ctx.tenant.id, organizationId: ctx.tenant.id, details: parsed.data });
  revalidatePath(`/t/${slug}`, "layout");
  return { error: null, ok: "Saved.", values };
}

const paymentInput = z.object({
  environment: z.enum(["SANDBOX", "PRODUCTION"]),
  paymentMode: z.enum(["OWN", "CENTRAL"]).optional(),
  serverKey: z
    .string()
    .trim()
    .max(200)
    // Midtrans Server Keys look like SB-Mid-server-… / Mid-server-… and may include `.`, `_`, and `~`.
    .refine((k) => k === "" || /^[A-Za-z0-9_\-:.~]+$/.test(k) && k.length >= 10, "That does not look like a Midtrans server key."),
  signatureSecret: z
    .string()
    .trim()
    .max(200)
    .refine(
      (k) => k === "" || (/^[A-Za-z0-9_\-:.~]+$/.test(k) && k.length >= 10),
      "That does not look like a Midtrans Signature Secret Key.",
    ),
});

export async function savePaymentSettings(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = { environment: String(formData.get("environment") ?? ""), paymentMode: String(formData.get("paymentMode") ?? "") };
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can change payment settings.", ok: null, values };
  const parsed = paymentInput.safeParse({
    environment: formData.get("environment"),
    paymentMode: formData.get("paymentMode") || undefined,
    serverKey: formData.get("serverKey") ?? "",
    signatureSecret: formData.get("signatureSecret") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", ok: null, values };
  const v = parsed.data;
  const db = getPrisma();
  const org = await db.organization.findUniqueOrThrow({ where: { id: ctx.tenant.id } });

  // Only Snap2Snap staff decide whether guests pay into the central account.
  const paymentMode = ctx.viewer.isPlatformAdmin && v.paymentMode ? v.paymentMode : org.paymentMode;
  const data: {
    midtransEnvironment: typeof v.environment;
    paymentMode: typeof paymentMode;
    midtransServerKeyEnc?: string;
    midtransServerKeyHint?: string;
    midtransSignatureSecretEnc?: string;
    midtransSignatureSecretHint?: string;
    midtransPrevSignatureSecretEnc?: string | null;
    midtransPrevSignatureSecretExpiresAt?: Date | null;
  } = {
    midtransEnvironment: v.environment,
    paymentMode,
  };

  let note = "Saved.";
  if (v.serverKey) {
    if (v.environment === "SANDBOX" && !v.serverKey.startsWith("SB-Mid-server-")) {
      return { error: "Sandbox Server Keys start with “SB-Mid-server-”. Do not paste the Client Key or Signature Secret Key.", ok: null, values };
    }
    if (v.environment === "PRODUCTION" && (v.serverKey.startsWith("SB-") || !v.serverKey.startsWith("Mid-server-"))) {
      return { error: "Production Server Keys start with “Mid-server-”. Pick Sandbox for an SB- key, and do not paste the Client Key.", ok: null, values };
    }
    const check = await checkServerKey({ serverKey: v.serverKey, environment: v.environment, signatureSecret: null });
    if (!check.ok && (check.message.startsWith("Midtrans rejected") || check.message.includes("403 Forbidden"))) {
      return { error: check.message, ok: null, values };
    }
    try {
      data.midtransServerKeyEnc = encryptSecret(v.serverKey, secretsKey());
    } catch (err) {
      if (err instanceof PaymentNotConfiguredError) {
        return { error: "The server cannot store keys yet (SECRETS_KEY is not set). Contact MemoriAbadi.", ok: null, values };
      }
      throw err;
    }
    data.midtransServerKeyHint = v.serverKey.slice(-4);
    note = check.ok ? "Saved. Midtrans accepted the key." : `Saved, but the key could not be checked: ${check.message}`;
  }

  if (v.signatureSecret) {
    let signatureSecret: string;
    try {
      signatureSecret = normalizeMidtransSignatureSecret(v.signatureSecret);
    } catch (err) {
      if (err instanceof PaymentNotConfiguredError) return { error: err.message, ok: null, values };
      throw err;
    }
    try {
      data.midtransSignatureSecretEnc = encryptSecret(signatureSecret, secretsKey());
    } catch (err) {
      if (err instanceof PaymentNotConfiguredError) {
        return { error: "The server cannot store keys yet (SECRETS_KEY is not set). Contact MemoriAbadi.", ok: null, values };
      }
      throw err;
    }
    if (org.midtransSignatureSecretEnc) {
      let currentPlain: string | null = null;
      try {
        currentPlain = decryptSecret(org.midtransSignatureSecretEnc, secretsKey()).trim();
      } catch {
        currentPlain = null;
      }
      if (currentPlain !== signatureSecret) {
        data.midtransPrevSignatureSecretEnc = org.midtransSignatureSecretEnc;
        data.midtransPrevSignatureSecretExpiresAt = signatureRotationExpiry();
      }
    }
    data.midtransSignatureSecretHint = signatureSecret.slice(-4);
    note = note === "Saved." ? "Saved Signature Secret Key." : `${note} Signature Secret Key saved.`;
    if (data.midtransPrevSignatureSecretExpiresAt) {
      note = `${note} Previous Signature Secret remains valid until ${data.midtransPrevSignatureSecretExpiresAt.toISOString()}.`;
    }
  }

  await db.organization.update({ where: { id: org.id }, data });
  await audit(ctx.viewer, {
    action: "payments.settings",
    targetType: "Organization",
    targetId: org.id,
    organizationId: org.id,
    details: {
      environment: v.environment,
      paymentMode,
      keyChanged: Boolean(v.serverKey),
      signatureSecretChanged: Boolean(v.signatureSecret),
    },
  });
  revalidatePath(`/t/${slug}/settings`);
  return { error: null, ok: note, values };
}

export async function removeServerKey(slug: string, prev?: FormState): Promise<FormState> {
  void prev;
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can remove the Midtrans key.", ok: null, values: {} };
  await getPrisma().organization.update({ where: { id: ctx.tenant.id }, data: { midtransServerKeyEnc: null, midtransServerKeyHint: null } });
  await audit(ctx.viewer, { action: "payments.key_removed", targetType: "Organization", targetId: ctx.tenant.id, organizationId: ctx.tenant.id });
  revalidatePath(`/t/${slug}/settings`);
  return { error: null, ok: "Saved Midtrans key removed.", values: {} };
}

const ROLES = ["OWNER", "ADMIN", "OPERATOR", "VIEWER"] as const;
const memberInput = z.object({
  email: z.string().trim().toLowerCase().email("Enter an email address."),
  role: z.enum(ROLES),
});

/** Only owners (and staff) may hand out or take away the owner role. */
const canGrant = (ctx: TenantContext, role: OrganizationMemberRole) => role !== "OWNER" || ctx.role === "OWNER" || ctx.role === "PLATFORM";

/** Add someone who already has a Snap2Snap Cloud account (they sign up first, then the owner adds them). */
export async function addMember(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? ""), role: String(formData.get("role") ?? "") };
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can add people.", ok: null, values };
  const parsed = memberInput.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", ok: null, values };
  if (!canGrant(ctx, parsed.data.role)) return { error: "Only an owner can add another owner.", ok: null, values };
  const db = getPrisma();
  const user = await db.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } });
  if (!user) {
    return {
      error: "No account with this email. Ask MemoriAbadi to provision their account, then add them here.",
      ok: null,
      values,
    };
  }
  const existing = await db.organizationMember.findUnique({ where: { userId_organizationId: { userId: user.id, organizationId: ctx.tenant.id } } });
  if (existing) return { error: "This person is already a member.", ok: null, values };
  await db.organizationMember.create({ data: { userId: user.id, organizationId: ctx.tenant.id, role: parsed.data.role } });
  await audit(ctx.viewer, { action: "member.add", targetType: "User", targetId: user.id, organizationId: ctx.tenant.id, details: parsed.data });
  revalidatePath(`/t/${slug}/settings`);
  return { error: null, ok: `${parsed.data.email} added.`, values: {} };
}

export async function updateMember(slug: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = { userId: String(formData.get("userId") ?? ""), op: String(formData.get("op") ?? ""), role: String(formData.get("role") ?? "") };
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can manage people.", ok: null, values };
  const userId = values.userId;
  const op = values.op;
  const role = z.enum(ROLES).safeParse(formData.get("role"));
  if (!z.string().uuid().safeParse(userId).success) return { error: "Invalid member.", ok: null, values };
  const db = getPrisma();
  const member = await db.organizationMember.findUnique({ where: { userId_organizationId: { userId, organizationId: ctx.tenant.id } } });
  if (!member) return { error: "Member not found.", ok: null, values };
  if (!canGrant(ctx, member.role)) return { error: "You cannot change this member.", ok: null, values };
  const owners = await db.organizationMember.count({ where: { organizationId: ctx.tenant.id, role: "OWNER" } });
  const lastOwner = member.role === "OWNER" && owners <= 1;

  if (op === "remove") {
    if (lastOwner) return { error: "A business must keep at least one owner.", ok: null, values };
    await db.organizationMember.delete({ where: { id: member.id } });
    await audit(ctx.viewer, { action: "member.remove", targetType: "User", targetId: userId, organizationId: ctx.tenant.id });
    revalidatePath(`/t/${slug}/settings`);
    return { error: null, ok: "Member removed.", values: {} };
  }
  if (op === "role" && role.success && role.data !== member.role) {
    if (!canGrant(ctx, role.data)) return { error: "Only an owner can grant the owner role.", ok: null, values };
    if (lastOwner) return { error: "A business must keep at least one owner.", ok: null, values };
    await db.organizationMember.update({ where: { id: member.id }, data: { role: role.data } });
    await audit(ctx.viewer, { action: "member.role", targetType: "User", targetId: userId, organizationId: ctx.tenant.id, details: { from: member.role, to: role.data } });
    revalidatePath(`/t/${slug}/settings`);
    return { error: null, ok: "Role updated.", values: {} };
  }
  return { error: null, ok: null, values };
}
