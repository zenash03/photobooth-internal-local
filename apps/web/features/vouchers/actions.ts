"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { canManage, requireTenant, type TenantContext } from "@/lib/server/tenant";
import { VoucherAdminError } from "@/lib/server/vouchers/errors";
import { assignVoucher, createVoucher, createVoucherBatch, disableVoucher } from "@/lib/server/vouchers/service";

export type ActionResult = { error: string | null; ok: string | null };
export type CreateVoucherState = {
  error: string | null;
  created: Array<{ id: string; code: string }> | null;
  values: Record<string, string>;
};

function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData.entries()) if (typeof v === "string" && !k.startsWith("$")) out[k] = v;
  return out;
}

async function managerCtx(slug: string): Promise<TenantContext | null> {
  const ctx = await requireTenant(slug);
  return canManage(ctx.role) ? ctx : null;
}

function expiryFromDate(value: string): Date | null {
  const date = new Date(`${value}T23:59:59+07:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const createInput = z.object({
  photoboxId: z.string().uuid("Pick a photobox."),
  expiresAt: z.string().min(1, "Pick an expiration date."),
  code: z.string().trim().max(32).optional(),
  batchId: z.string().trim().max(80).optional(),
});

export async function createVoucherAction(slug: string, _prev: CreateVoucherState, formData: FormData): Promise<CreateVoucherState> {
  const values = formValues(formData);
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can create vouchers.", created: null, values };
  const parsed = createInput.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", created: null, values };
  const expiresAt = expiryFromDate(parsed.data.expiresAt);
  if (!expiresAt) return { error: "Pick a valid expiration date.", created: null, values };
  try {
    const created = await createVoucher({
      organizationId: ctx.tenant.id,
      photoboxId: parsed.data.photoboxId,
      expiresAt,
      ...(parsed.data.code ? { code: parsed.data.code } : {}),
      batchId: parsed.data.batchId || null,
    });
    await audit(ctx.viewer, {
      action: "voucher.create",
      targetType: "Voucher",
      targetId: created.id,
      organizationId: ctx.tenant.id,
      details: { photoboxId: created.photoboxId, batchId: created.batchId },
    });
    revalidatePath(`/t/${slug}/vouchers`);
    revalidatePath(`/t/${slug}/photoboxes/${created.photoboxId}/vouchers`);
    return { error: null, created: [{ id: created.id, code: created.code }], values: {} };
  } catch (err) {
    return { error: err instanceof VoucherAdminError ? err.message : "Could not create the voucher.", created: null, values };
  }
}

const batchInput = z.object({
  photoboxId: z.string().uuid("Pick a photobox."),
  expiresAt: z.string().min(1, "Pick an expiration date."),
  quantity: z.coerce.number().int().min(1).max(500),
  batchId: z.string().trim().max(80).optional(),
});

export async function createVoucherBatchAction(slug: string, _prev: CreateVoucherState, formData: FormData): Promise<CreateVoucherState> {
  const values = formValues(formData);
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can generate vouchers.", created: null, values };
  const parsed = batchInput.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", created: null, values };
  const expiresAt = expiryFromDate(parsed.data.expiresAt);
  if (!expiresAt) return { error: "Pick a valid expiration date.", created: null, values };
  try {
    const batch = await createVoucherBatch({
      organizationId: ctx.tenant.id,
      photoboxId: parsed.data.photoboxId,
      expiresAt,
      quantity: parsed.data.quantity,
      batchId: parsed.data.batchId || null,
    });
    await audit(ctx.viewer, {
      action: "voucher.batch",
      targetType: "VoucherBatch",
      targetId: batch.batchId,
      organizationId: ctx.tenant.id,
      details: { photoboxId: parsed.data.photoboxId, quantity: batch.vouchers.length },
    });
    revalidatePath(`/t/${slug}/vouchers`);
    revalidatePath(`/t/${slug}/photoboxes/${parsed.data.photoboxId}/vouchers`);
    return { error: null, created: batch.vouchers.map((v) => ({ id: v.id, code: v.code })), values: {} };
  } catch (err) {
    return { error: err instanceof VoucherAdminError ? err.message : "Could not generate the batch.", created: null, values };
  }
}

export async function disableVoucherAction(slug: string, voucherId: string, prev: ActionResult, formData: FormData): Promise<ActionResult> {
  void prev;
  void formData;
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can disable vouchers.", ok: null };
  try {
    await disableVoucher({ organizationId: ctx.tenant.id, voucherId });
    await audit(ctx.viewer, {
      action: "voucher.disable",
      targetType: "Voucher",
      targetId: voucherId,
      organizationId: ctx.tenant.id,
    });
    revalidatePath(`/t/${slug}/vouchers`);
    revalidatePath(`/t/${slug}/vouchers/${voucherId}`);
    return { error: null, ok: "Voucher disabled." };
  } catch (err) {
    return { error: err instanceof VoucherAdminError ? err.message : "Could not disable the voucher.", ok: null };
  }
}

export async function assignVoucherAction(slug: string, voucherId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const ctx = await managerCtx(slug);
  if (!ctx) return { error: "Only owners and admins can assign vouchers.", ok: null };
  const photoboxId = String(formData.get("photoboxId") ?? "");
  if (!z.string().uuid().safeParse(photoboxId).success) return { error: "Pick a photobox.", ok: null };
  try {
    await assignVoucher({ organizationId: ctx.tenant.id, voucherId, photoboxId });
    await audit(ctx.viewer, {
      action: "voucher.assign",
      targetType: "Voucher",
      targetId: voucherId,
      organizationId: ctx.tenant.id,
      details: { photoboxId },
    });
    revalidatePath(`/t/${slug}/vouchers`);
    revalidatePath(`/t/${slug}/vouchers/${voucherId}`);
    return { error: null, ok: "Voucher assigned." };
  } catch (err) {
    return { error: err instanceof VoucherAdminError ? err.message : "Could not assign the voucher.", ok: null };
  }
}
