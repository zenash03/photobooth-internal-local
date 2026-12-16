import type { MailMessage, MailResult } from "./mail";
import { sendMail } from "./mail";

export const EXPIRY_NOTICE_RESET = {
  expiryNoticeStatus: null,
  expiryNoticeExpiresAt: null,
  expiryNoticeSentAt: null,
  expiryNoticeAttemptedAt: null,
  expiryNoticeError: null,
};

export type ExpiryNoticeLicense = {
  id: string;
  label: string;
  type: "LIFETIME" | "EXPIRING";
  expiresAt: Date | null;
  expiryNoticeStatus: string | null;
  expiryNoticeExpiresAt: Date | null;
  organizationId: string;
  organization: {
    name: string;
    members: Array<{ user: { email: string } }>;
  };
};

export function expiryNoticeDue(
  license: Pick<ExpiryNoticeLicense, "type" | "expiresAt" | "expiryNoticeStatus" | "expiryNoticeExpiresAt">,
  now = new Date(),
): boolean {
  if (license.type !== "EXPIRING" || license.expiresAt === null || license.expiresAt > now) return false;
  if (
    license.expiryNoticeStatus === "sent" &&
    license.expiryNoticeExpiresAt !== null &&
    license.expiryNoticeExpiresAt.getTime() === license.expiresAt.getTime()
  ) {
    return false;
  }
  return true;
}

export function expiryNoticeRecipients(license: ExpiryNoticeLicense): string[] {
  const emails = license.organization.members.map((m) => m.user.email).filter(Boolean);
  return [...new Set(emails)];
}

export function expiryNoticeMessage(license: ExpiryNoticeLicense): MailMessage {
  const ends = license.expiresAt ? license.expiresAt.toISOString() : "unknown";
  return {
    to: expiryNoticeRecipients(license),
    subject: `MemoriAbadi license expired: ${license.label}`,
    text: [
      `The license "${license.label}" for ${license.organization.name} expired at ${ends}.`,
      "",
      "Booths bound to this license can keep running. Please contact MemoriAbadi to renew or extend the license.",
    ].join("\n"),
  };
}

export type ExpiryNoticeDb = {
  license: {
    findMany: (args: {
      where: Record<string, unknown>;
      include: Record<string, unknown>;
    }) => Promise<ExpiryNoticeLicense[]>;
    update: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<unknown>;
  };
};

export type NotifyExpiredResult = {
  sent: number;
  failed: number;
  skipped: number;
};

export async function notifyExpiredLicenses(
  now: Date,
  deps: { db: ExpiryNoticeDb; send?: (message: MailMessage) => Promise<MailResult> },
): Promise<NotifyExpiredResult> {
  const db = deps.db;
  const mail = deps.send ?? sendMail;
  const licenses = await db.license.findMany({
    where: { type: "EXPIRING", expiresAt: { lte: now } },
    include: {
      organization: {
        select: {
          name: true,
          members: {
            where: { role: "OWNER" },
            orderBy: { createdAt: "asc" },
            select: { user: { select: { email: true } } },
          },
        },
      },
    },
  });

  let sent = 0;
  let failed = 0;
  let skipped = 0;

  for (const license of licenses) {
    if (!expiryNoticeDue(license, now)) {
      skipped += 1;
      continue;
    }
    const message = expiryNoticeMessage(license);
    if (message.to.length === 0) {
      await db.license.update({
        where: { id: license.id },
        data: {
          expiryNoticeStatus: "failed",
          expiryNoticeExpiresAt: license.expiresAt,
          expiryNoticeAttemptedAt: now,
          expiryNoticeError: "no owner email",
        },
      });
      failed += 1;
      continue;
    }
    const result = await mail(message);
    if (result.ok) {
      await db.license.update({
        where: { id: license.id },
        data: {
          expiryNoticeStatus: "sent",
          expiryNoticeExpiresAt: license.expiresAt,
          expiryNoticeSentAt: now,
          expiryNoticeAttemptedAt: now,
          expiryNoticeError: null,
        },
      });
      sent += 1;
    } else {
      await db.license.update({
        where: { id: license.id },
        data: {
          expiryNoticeStatus: "failed",
          expiryNoticeExpiresAt: license.expiresAt,
          expiryNoticeAttemptedAt: now,
          expiryNoticeError: result.error.slice(0, 500),
        },
      });
      failed += 1;
    }
  }

  return { sent, failed, skipped };
}
