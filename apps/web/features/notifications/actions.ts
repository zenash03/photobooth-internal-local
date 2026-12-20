"use server";

import { revalidatePath } from "next/cache";
import { getPrisma } from "@memori-abadi/database";
import { requireTenant } from "@/lib/server/tenant";

export async function markAllRead(slug: string): Promise<void> {
  const ctx = await requireTenant(slug);
  if (ctx.role === "PLATFORM") return;
  await getPrisma().organizationMember.update({
    where: { userId_organizationId: { userId: ctx.viewer.id, organizationId: ctx.tenant.id } },
    data: { notificationsReadAt: new Date() },
  });
  revalidatePath(`/t/${slug}`, "layout");
}
