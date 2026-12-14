"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@snap2snap/database";
import { generateLicenseKey, hashLicenseKey, licenseKeyHint } from "@snap2snap/security";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/auth";

export type CreateLicenseState = {
  error: string | null;
  /** The plain key, returned once right after creation and never stored. */
  created: { id: string; key: string; label: string } | null;
  /** Submitted values, so the form keeps them after an error (React resets forms after an action). */
  values: Record<string, string>;
};

function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

const expiryInput = z
  .object({
    type: z.enum(["LIFETIME", "EXPIRING"]),
    expiresAt: z.string().optional(),
  })
  .transform((v, ctx) => {
    if (v.type === "LIFETIME") return { type: v.type, expiresAt: null };
    // <input type="date"> gives YYYY-MM-DD; the license ends at the end of that day (UTC+7, WIB).
    const date = v.expiresAt ? new Date(`${v.expiresAt}T23:59:59+07:00`) : null;
    if (!date || Number.isNaN(date.getTime())) {
      ctx.addIssue({ code: "custom", message: "Pick an expiration date." });
      return z.NEVER;
    }
    return { type: v.type, expiresAt: date };
  });

const createLicenseInput = z.object({
  organizationId: z.string().uuid("Pick an owner."),
  label: z.string().trim().min(1, "Give the license a name.").max(100),
});

export async function createLicense(_prev: CreateLicenseState, formData: FormData): Promise<CreateLicenseState> {
  const admin = await requireAdmin();
  const values = formValues(formData);
  const base = createLicenseInput.safeParse({
    organizationId: formData.get("organizationId"),
    label: formData.get("label"),
  });
  const expiry = expiryInput.safeParse({
    type: formData.get("type"),
    expiresAt: formData.get("expiresAt") || undefined,
  });
  if (!base.success) return { error: base.error.issues[0]?.message ?? "Invalid input", created: null, values };
  if (!expiry.success) return { error: expiry.error.issues[0]?.message ?? "Invalid input", created: null, values };
  if (expiry.data.expiresAt && expiry.data.expiresAt <= new Date()) {
    return { error: "The expiration date must be in the future.", created: null, values };
  }

  const db = getDb();
  const org = await db.organization.findUnique({ where: { id: base.data.organizationId } });
  if (!org) return { error: "Owner not found.", created: null, values };

  const key = generateLicenseKey();
  const license = await db.license.create({
    data: {
      organizationId: org.id,
      label: base.data.label,
      keyHash: hashLicenseKey(key)!,
      keyHint: licenseKeyHint(key),
      type: expiry.data.type,
      expiresAt: expiry.data.expiresAt,
    },
  });
  await audit(admin, {
    action: "license.create",
    targetType: "License",
    targetId: license.id,
    organizationId: org.id,
    details: { label: license.label, type: license.type, expiresAt: license.expiresAt?.toISOString() ?? null },
  });
  revalidatePath("/licenses");
  return { error: null, created: { id: license.id, key, label: license.label }, values: {} };
}

export type ActionResult = { error: string | null; ok: boolean };

export async function setLicenseEnabled(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("licenseId") ?? "");
  const enabled = formData.get("enabled") === "true";
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300) || null;

  const db = getDb();
  const license = await db.license.findUnique({ where: { id } });
  if (!license) return { error: "License not found.", ok: false };
  await db.license.update({
    where: { id },
    data: { enabled, disabledReason: enabled ? null : reason },
  });
  await audit(admin, {
    action: enabled ? "license.enable" : "license.disable",
    targetType: "License",
    targetId: id,
    organizationId: license.organizationId,
    details: enabled ? {} : { reason },
  });
  revalidatePath("/licenses");
  revalidatePath(`/licenses/${id}`);
  return { error: null, ok: true };
}

export async function updateLicenseExpiry(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("licenseId") ?? "");
  const expiry = expiryInput.safeParse({
    type: formData.get("type"),
    expiresAt: formData.get("expiresAt") || undefined,
  });
  if (!expiry.success) return { error: expiry.error.issues[0]?.message ?? "Invalid input", ok: false };

  const db = getDb();
  const license = await db.license.findUnique({ where: { id } });
  if (!license) return { error: "License not found.", ok: false };
  await db.license.update({ where: { id }, data: expiry.data });
  await audit(admin, {
    action: "license.update-expiry",
    targetType: "License",
    targetId: id,
    organizationId: license.organizationId,
    details: {
      from: { type: license.type, expiresAt: license.expiresAt?.toISOString() ?? null },
      to: { type: expiry.data.type, expiresAt: expiry.data.expiresAt?.toISOString() ?? null },
    },
  });
  revalidatePath("/licenses");
  revalidatePath(`/licenses/${id}`);
  return { error: null, ok: true };
}

/**
 * Unbind the license from its PC so it can be activated on another one. The old PC keeps its token
 * only so its next heartbeat gets a clear DEVICE_UNBOUND answer; it can no longer run.
 */
export async function resetLicenseBinding(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const admin = await requireAdmin();
  const id = String(formData.get("licenseId") ?? "");
  const db = getDb();
  const license = await db.license.findUnique({ where: { id }, include: { device: true } });
  if (!license) return { error: "License not found.", ok: false };
  if (!license.device) return { error: "This license is not bound to any PC.", ok: false };

  await db.device.update({ where: { id: license.device.id }, data: { licenseId: null } });
  await audit(admin, {
    action: "license.reset-binding",
    targetType: "License",
    targetId: id,
    organizationId: license.organizationId,
    details: { deviceId: license.device.id, hardwareId: license.device.hardwareId },
  });
  revalidatePath("/licenses");
  revalidatePath(`/licenses/${id}`);
  revalidatePath("/booths");
  return { error: null, ok: true };
}
