import { getPrisma } from "@memori-abadi/database";
import { notifyExpiredLicenses, type ExpiryNoticeDb } from "@/lib/server/expiry-notice";
import { processDueGalleryEmails } from "@/lib/server/gallery-email/service";
import {
  cleanupExpiredGuestSessions,
  summarizeGuestRetentionCleanup,
  type GuestRetentionCleanupResult,
} from "@/lib/server/guest-retention/cleanup";
import { createNotifications } from "./notify";

/** Seconds without a heartbeat before a booth counts as offline (3 missed heartbeats). */
export const OFFLINE_AFTER_SECONDS = 180;
export const HEALTH_RETENTION_DAYS = 30;
export const NOTIFICATION_RETENTION_DAYS = 90;
export const LOG_RETENTION_DAYS = 14;
/** Session, capture and print events feed the revenue/prints/frames reports, so they are kept longer. */
export const REPORT_EVENT_RETENTION_DAYS = 400;
const REPORT_EVENTS = ["session.started", "session.completed", "capture.succeeded", "capture.failed", "print.succeeded", "print.failed"];

const wibTime = new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Asia/Jakarta" });

export type SweepResult = {
  markedOffline: number;
  expiryNoticesSent: number;
  expiryNoticesFailed: number;
  galleryEmailsAccepted: number;
  galleryEmailsFailed: number;
  galleryEmailsRetry: number;
  guestRetention: GuestRetentionCleanupResult;
  deletedSamples: number;
  deletedNotifications: number;
  deletedLogs: number;
};

/**
 * Mark credentialed booths that stopped sending heartbeats as offline (one notification per outage)
 * and prune old history. Unlicensed devices with a token are included. Idempotent.
 */
export async function runSweep(now = new Date(), opts: { prune?: boolean } = {}): Promise<SweepResult> {
  const db = getPrisma();
  const cutoff = new Date(now.getTime() - OFFLINE_AFTER_SECONDS * 1000);

  const stale = await db.photobox.findMany({
    where: { tokenHash: { not: null }, connectionState: "ONLINE", lastSeenAt: { lt: cutoff } },
    select: { id: true, name: true, organizationId: true, lastSeenAt: true },
  });

  let markedOffline = 0;
  for (const d of stale) {
    const res = await db.photobox.updateMany({
      where: { id: d.id, connectionState: "ONLINE", lastSeenAt: { lt: cutoff } },
      data: { connectionState: "OFFLINE", connectionChangedAt: d.lastSeenAt ?? now },
    });
    if (res.count !== 1) continue; // another sweeper got it, or a heartbeat just arrived
    markedOffline++;
    await createNotifications(d, [
      {
        type: "device.offline",
        severity: "CRITICAL",
        title: `${d.name} is offline`,
        body: d.lastSeenAt ? `No check-in since ${wibTime.format(d.lastSeenAt)} WIB.` : null,
      },
    ]);
  }

  const expiry = await notifyExpiredLicenses(now, { db: db as unknown as ExpiryNoticeDb });
  const galleryEmail = await processDueGalleryEmails(now);
  const guestRetention = await cleanupExpiredGuestSessions({ now: () => now });

  let deletedSamples = 0;
  let deletedNotifications = 0;
  let deletedLogs = 0;
  if (opts.prune) {
    deletedLogs = (
      await db.deviceLog.deleteMany({
        where: {
          OR: [
            { at: { lt: new Date(now.getTime() - LOG_RETENTION_DAYS * 86400_000) }, OR: [{ event: null }, { event: { notIn: REPORT_EVENTS } }] },
            { at: { lt: new Date(now.getTime() - REPORT_EVENT_RETENTION_DAYS * 86400_000) } },
          ],
        },
      })
    ).count;
    deletedSamples = (
      await db.healthSample.deleteMany({
        where: { recordedAt: { lt: new Date(now.getTime() - HEALTH_RETENTION_DAYS * 86400_000) } },
      })
    ).count;
    deletedNotifications = (
      await db.notification.deleteMany({
        where: { createdAt: { lt: new Date(now.getTime() - NOTIFICATION_RETENTION_DAYS * 86400_000) } },
      })
    ).count;
  }

  return {
    markedOffline,
    expiryNoticesSent: expiry.sent,
    expiryNoticesFailed: expiry.failed,
    galleryEmailsAccepted: galleryEmail.accepted,
    galleryEmailsFailed: galleryEmail.failed,
    galleryEmailsRetry: galleryEmail.retry,
    guestRetention,
    deletedSamples,
    deletedNotifications,
    deletedLogs,
  };
}

export { summarizeGuestRetentionCleanup };
