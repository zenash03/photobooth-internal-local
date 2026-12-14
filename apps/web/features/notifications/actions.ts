"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@snap2snap/database";
import { requireUser } from "@/lib/server/auth";

export async function markAllRead(): Promise<void> {
  const user = await requireUser();
  await getDb().user.update({ where: { id: user.id }, data: { notificationsReadAt: new Date() } });
  revalidatePath("/", "layout");
}
