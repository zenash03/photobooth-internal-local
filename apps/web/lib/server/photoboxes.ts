import "server-only";
import { notFound } from "next/navigation";
import { getPrisma } from "@snap2snap/database";
import type { PhotoboxSummary } from "@/components/photobox";
import { asHealth, onlineStatus } from "./device-status";
import { licenseState } from "./licenses";
import { currentIssues } from "./monitoring/rules";
import { startOfTodayWib } from "./stats";

const ORDER = { offline: 0, online: 1, never: 2 } as const;

/** Every photobox of a tenant, with live status, issues and today's revenue/prints. Problems first. */
export async function photoboxSummaries(organizationId: string, now = new Date()): Promise<PhotoboxSummary[]> {
  const db = getPrisma();
  const since = startOfTodayWib(now);
  const [boxes, paid, prints] = await Promise.all([
    db.photobox.findMany({
      where: { organizationId },
      include: { license: { select: { type: true, expiresAt: true, enabled: true, disabledReason: true } } },
      orderBy: { name: "asc" },
    }),
    db.payment.groupBy({ by: ["photoboxId"], where: { organizationId, status: "PAID", createdAt: { gte: since } }, _sum: { amount: true } }),
    db.deviceLog.groupBy({ by: ["photoboxId"], where: { organizationId, event: "print.succeeded", at: { gte: since } }, _count: { _all: true } }),
  ]);
  const summaries = boxes.map((b): PhotoboxSummary => {
    const health = asHealth(b.lastHealth);
    const status = b.licenseId ? onlineStatus(b.lastSeenAt, now) : "never";
    return {
      id: b.id,
      name: b.name,
      location: b.location,
      appVersion: b.appVersion,
      lastSeenAt: b.lastSeenAt,
      status,
      health,
      issues: status === "online" ? currentIssues(health) : [],
      licenseOff: !b.license || licenseState(b.license, now).status !== "active",
      paidToday: paid.find((p) => p.photoboxId === b.id)?._sum.amount ?? 0,
      printsToday: prints.find((p) => p.photoboxId === b.id)?._count._all ?? 0,
    };
  });
  return summaries.sort((a, b) => {
    const pa = a.issues.length || a.licenseOff ? 0 : 1;
    const pb = b.issues.length || b.licenseOff ? 0 : 1;
    return ORDER[a.status] - ORDER[b.status] || pa - pb || a.name.localeCompare(b.name);
  });
}

/** One photobox of the tenant, or 404. */
export async function requirePhotobox(organizationId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const box = await getPrisma().photobox.findFirst({ where: { id, organizationId }, include: { license: true } });
  if (!box) notFound();
  return box;
}
