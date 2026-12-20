"use server";

import { getPrisma } from "@memori-abadi/database";
import { z } from "zod";
import { audit } from "@/lib/server/audit";
import { canManage, requireTenant } from "@/lib/server/tenant";

export type DetailsState = { error: string | null; ok: string | null };

const input = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(100),
  location: z.string().trim().max(120),
});

/** Rename a photobox or set where it stands. The desktop app's own name is only the initial value. */
export async function updatePhotoboxDetails(slug: string, id: string, _prev: DetailsState, formData: FormData): Promise<DetailsState> {
  const ctx = await requireTenant(slug);
  if (!canManage(ctx.role)) return { error: "Only owners and admins can change this.", ok: null };
  const parsed = input.safeParse({ name: formData.get("name") ?? "", location: formData.get("location") ?? "" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input", ok: null };
  const { count } = await getPrisma().photobox.updateMany({
    where: { id, organizationId: ctx.tenant.id },
    data: { name: parsed.data.name, location: parsed.data.location || null },
  });
  if (!count) return { error: "Photobox not found.", ok: null };
  await audit(ctx.viewer, { action: "photobox.update", targetType: "photobox", targetId: id, organizationId: ctx.tenant.id, details: parsed.data });
  return { error: null, ok: "Saved." };
}
