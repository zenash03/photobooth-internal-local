import "server-only";
import { getDb, type Prisma } from "@snap2snap/database";
import type { CurrentUser } from "./auth";

export async function audit(
  actor: CurrentUser,
  entry: {
    action: string;
    targetType: string;
    targetId: string;
    organizationId?: string | null;
    details?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await getDb().auditLog.create({
    data: {
      actorUserId: actor.id,
      actorEmail: actor.email,
      organizationId: entry.organizationId ?? null,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      ...(entry.details !== undefined ? { details: entry.details } : {}),
    },
  });
}
