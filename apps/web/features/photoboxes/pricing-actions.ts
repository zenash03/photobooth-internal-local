"use server";

import { revalidatePath } from "next/cache";
import { audit } from "@/lib/server/audit";
import { PricingAdminError } from "@/lib/server/pricing/errors";
import { parseNonNegativeInt, upsertPhotoboxPricing } from "@/lib/server/pricing/service";
import { canManage, requireTenant } from "@/lib/server/tenant";

export type PricingState = { error: string | null; ok: string | null };

export async function updatePhotoboxPricing(
  slug: string,
  id: string,
  _prev: PricingState,
  formData: FormData,
): Promise<PricingState> {
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return { error: "Only owners and admins can change pricing.", ok: null };
  try {
    const capturePrice = parseNonNegativeInt(formData.get("capturePrice"), "capture fee");
    const printPrice = parseNonNegativeInt(formData.get("printPrice"), "print fee");
    const saved = await upsertPhotoboxPricing({
      organizationId: ctx.tenant.id,
      photoboxId: id,
      capturePrice,
      printPrice,
    });
    await audit(ctx.viewer, {
      action: "photobox.pricing",
      targetType: "photobox",
      targetId: id,
      organizationId: ctx.tenant.id,
      details: { capturePrice: saved.capturePrice, printPrice: saved.printPrice, version: saved.version },
    });
    revalidatePath(`/t/${slug}/photoboxes/${id}`);
    return { error: null, ok: "Pricing saved." };
  } catch (err) {
    return { error: err instanceof PricingAdminError ? err.message : "Could not save pricing.", ok: null };
  }
}
