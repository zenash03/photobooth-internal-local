import "server-only";
import { getPrisma, type Prisma } from "@memori-abadi/database";

export async function audit(
  actor: { id: string; email: string },
  entry: {
    action: string;
    targetType: string;
    targetId: string;
    organizationId?: string | null;
    details?: Prisma.InputJsonValue;
  },
): Promise<void> {
  await getPrisma().auditLog.create({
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
