"use server";

import { revalidatePath } from "next/cache";
import { getPrisma } from "@memori-abadi/database";
import { generateLicenseKey, hashLicenseKey, licenseKeyHint } from "@memori-abadi/security";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { EXPIRY_NOTICE_RESET } from "@/lib/server/expiry-notice";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";

export type ActionResult = { error: string | null; ok: string | null };
export type RequestState = { error: string | null; sent: boolean; values: Record<string, string> };
export type CreateLicenseState = {
  error: string | null;
  /** The plain key, returned once right after creation and never stored. */
  created: { id: string; key: string; label: string } | null;
  values: Record<string, string>;
};

function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

/** Platform admins only: they sell and control licenses. */
async function platformCtx(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return ctx.viewer.isPlatformAdmin ? ctx : null;
}

const expiryInput = z
  .object({ type: z.enum(["LIFETIME", "EXPIRING"]), expiresAt: z.string().optional() })
  .transform((v, ctx) => {
    if (v.type === "LIFETIME") return { type: v.type, expiresAt: null };
    // <input type="date"> gives YYYY-MM-DD; the license ends at the end of that day in WIB.
    const date = v.expiresAt ? new Date(`${v.expiresAt}T23:59:59+07:00`) : null;
    if (!date || Number.isNaN(date.getTime())) {
      ctx.addIssue({ code: "custom", message: "Pick an expiration date." });
      return z.NEVER;
    }
    return { type: v.type, expiresAt: date };
  });

const requestInput = z.object({
  photoboxName: z.string().trim().min(1, "Name the photobox the license is for.").max(100),
  quantity: z.coerce.number().int().min(1).max(20),
  note: z.string().trim().max(500).optional(),
});

/** A tenant asks our team for license keys. */
export async function requestLicense(slug: string, _prev: RequestState, formData: FormData): Promise<RequestState> {
  const ctx = await requireTenant(slug);
  const values = formValues(formData);
  if (!canManage(ctx.role)) return { error: "Only owners and admins can request licenses.", sent: false, values };
  const parsed = requestInput.safeParse({
    photoboxName: formData.get("photoboxName"),
    quantity: formData.get("quantity") || 1,
    note: formData.get("note") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", sent: false, values };
  const db = getPrisma();
  const open = await db.licenseRequest.count({ where: { organizationId: ctx.tenant.id, status: "PENDING" } });
  if (open >= 5) return { error: "You already have 5 open requests. Our team will get back to you soon.", sent: false, values };
  const req = await db.licenseRequest.create({
    data: {
      organizationId: ctx.tenant.id,
      requestedById: ctx.viewer.id,
      requestedBy: ctx.viewer.email,
      photoboxName: parsed.data.photoboxName,
      quantity: parsed.data.quantity,
      note: parsed.data.note ?? null,
    },
  });
  await audit(ctx.viewer, { action: "license.request", targetType: "LicenseRequest", targetId: req.id, organizationId: ctx.tenant.id, details: parsed.data });
  revalidatePath(`/t/${slug}/licenses`);
  return { error: null, sent: true, values: {} };
}

const createInput = z.object({
  label: z.string().trim().min(1, "Give the license a name.").max(100),
  requestId: z.string().uuid().optional(),
});

export async function createLicense(slug: string, _prev: CreateLicenseState, formData: FormData): Promise<CreateLicenseState> {
  const ctx = await platformCtx(slug);
  const values = formValues(formData);
  if (!ctx) return { error: "Only the MemoriAbadi team can generate licenses.", created: null, values };
  const base = createInput.safeParse({ label: formData.get("label"), requestId: formData.get("requestId") || undefined });
  const expiry = expiryInput.safeParse({ type: formData.get("type"), expiresAt: formData.get("expiresAt") || undefined });
  if (!base.success) return { error: base.error.issues[0]?.message ?? "Invalid input", created: null, values };
  if (!expiry.success) return { error: expiry.error.issues[0]?.message ?? "Invalid input", created: null, values };
  if (expiry.data.expiresAt && expiry.data.expiresAt <= new Date()) {
    return { error: "The expiration date must be in the future.", created: null, values };
  }

  const db = getPrisma();
  const key = generateLicenseKey();
  const license = await db.$transaction(async (tx) => {
    const created = await tx.license.create({
      data: {
        organizationId: ctx.tenant.id,
        label: base.data.label,
        keyHash: hashLicenseKey(key)!,
        keyHint: licenseKeyHint(key),
        type: expiry.data.type,
        expiresAt: expiry.data.expiresAt,
      },
    });
    if (base.data.requestId) {
      await tx.licenseRequest.updateMany({
        where: { id: base.data.requestId, organizationId: ctx.tenant.id, status: "PENDING" },
        data: { status: "FULFILLED", licenseId: created.id, decidedAt: new Date() },
      });
    }
    return created;
  });
  await audit(ctx.viewer, {
    action: "license.create",
    targetType: "License",
    targetId: license.id,
    organizationId: ctx.tenant.id,
    details: { label: license.label, type: license.type, expiresAt: license.expiresAt?.toISOString() ?? null, requestId: base.data.requestId ?? null },
  });
  revalidatePath(`/t/${slug}/licenses`);
  return { error: null, created: { id: license.id, key, label: license.label }, values: {} };
}

async function licenseOf(ctx: TenantContext, id: string) {
  if (!z.string().uuid().safeParse(id).success) return null;
  return getPrisma().license.findFirst({ where: { id, organizationId: ctx.tenant.id }, include: { photobox: true } });
}

export async function setLicenseEnabled(slug: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await platformCtx(slug);
  if (!ctx) return { error: "Only the MemoriAbadi team can turn licenses on or off.", ok: null };
  const license = await licenseOf(ctx, String(formData.get("licenseId") ?? ""));
  if (!license) return { error: "License not found.", ok: null };
  const enabled = formData.get("enabled") === "true";
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300) || null;
  await getPrisma().license.update({ where: { id: license.id }, data: { enabled, disabledReason: enabled ? null : reason } });
  await audit(ctx.viewer, {
    action: enabled ? "license.enable" : "license.disable",
    targetType: "License",
    targetId: license.id,
    organizationId: ctx.tenant.id,
    details: enabled ? {} : { reason },
  });
  revalidatePath(`/t/${slug}/licenses`);
  return { error: null, ok: enabled ? "License turned on." : "License turned off." };
}

export async function updateLicenseExpiry(slug: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await platformCtx(slug);
  if (!ctx) return { error: "Only the MemoriAbadi team can change a license's duration.", ok: null };
  const license = await licenseOf(ctx, String(formData.get("licenseId") ?? ""));
  if (!license) return { error: "License not found.", ok: null };
  const expiry = expiryInput.safeParse({ type: formData.get("type"), expiresAt: formData.get("expiresAt") || undefined });
  if (!expiry.success) return { error: expiry.error.issues[0]?.message ?? "Invalid input", ok: null };
  await getPrisma().license.update({
    where: { id: license.id },
    data: { ...expiry.data, ...EXPIRY_NOTICE_RESET },
  });
  await audit(ctx.viewer, {
    action: "license.update-expiry",
    targetType: "License",
    targetId: license.id,
    organizationId: ctx.tenant.id,
    details: {
      from: { type: license.type, expiresAt: license.expiresAt?.toISOString() ?? null },
      to: { type: expiry.data.type, expiresAt: expiry.data.expiresAt?.toISOString() ?? null },
    },
  });
  revalidatePath(`/t/${slug}/licenses`);
  return { error: null, ok: "Saved." };
}

/**
 * Unbind the license from its PC. Device identity and token stay so the booth can keep reporting
 * health; the key can then be activated on another PC.
 */
export async function resetLicenseBinding(slug: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await platformCtx(slug);
  if (!ctx) return { error: "Only the MemoriAbadi team can move a license to another PC.", ok: null };
  const license = await licenseOf(ctx, String(formData.get("licenseId") ?? ""));
  if (!license) return { error: "License not found.", ok: null };
  if (!license.photobox) return { error: "This license is not bound to any PC.", ok: null };
  const { unbindLicensePhotobox } = await import("@/lib/server/device-activate");
  const { unbound } = await unbindLicensePhotobox({
    licenseId: license.id,
    photoboxId: license.photobox.id,
  });
  if (!unbound) return { error: "This license is not bound to any PC.", ok: null };
  await audit(ctx.viewer, {
    action: "license.reset-binding",
    targetType: "License",
    targetId: license.id,
    organizationId: ctx.tenant.id,
    details: { photoboxId: license.photobox.id, hardwareId: license.photobox.hardwareId, tokenRevoked: false },
  });
  revalidatePath(`/t/${slug}/licenses`);
  return { error: null, ok: "Unbound. The key can now be activated on another PC." };
}

export async function declineRequest(slug: string, formData: FormData): Promise<void> {
  const ctx = await platformCtx(slug);
  if (!ctx) return;
  const id = String(formData.get("requestId") ?? "");
  if (!z.string().uuid().safeParse(id).success) return;
  await getPrisma().licenseRequest.updateMany({
    where: { id, organizationId: ctx.tenant.id, status: "PENDING" },
    data: { status: "DECLINED", decidedAt: new Date(), decisionNote: String(formData.get("note") ?? "").trim().slice(0, 300) || null },
  });
  await audit(ctx.viewer, { action: "license.request-declined", targetType: "LicenseRequest", targetId: id, organizationId: ctx.tenant.id });
  revalidatePath(`/t/${slug}/licenses`);
}
