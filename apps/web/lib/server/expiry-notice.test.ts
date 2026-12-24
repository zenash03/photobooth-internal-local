import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EXPIRY_NOTICE_RESET,
  expiryNoticeDue,
  expiryNoticeMessage,
  notifyExpiredLicenses,
  type ExpiryNoticeDb,
  type ExpiryNoticeLicense,
} from "./expiry-notice";

const now = new Date("2026-06-15T12:00:00.000Z");
const expiredAt = new Date("2026-06-01T16:59:59.000Z");

function lic(partial: Partial<ExpiryNoticeLicense> = {}): ExpiryNoticeLicense {
  return {
    id: "lic-1",
    label: "Booth A",
    type: "EXPIRING",
    expiresAt: expiredAt,
    expiryNoticeStatus: null,
    expiryNoticeExpiresAt: null,
    organizationId: "org-1",
    organization: {
      name: "Demo Foto Studio",
      members: [{ user: { email: "owner@demo.test" } }],
    },
    ...partial,
  };
}

function dbFor(rows: ExpiryNoticeLicense[]): {
  db: ExpiryNoticeDb;
  updates: Array<{ id: string; data: Record<string, unknown> }>;
} {
  const updates: Array<{ id: string; data: Record<string, unknown> }> = [];
  return {
    updates,
    db: {
      license: {
        findMany: async () => rows,
        update: async ({ where, data }) => {
          updates.push({ id: where.id, data });
          return {};
        },
      },
    },
  };
}

describe("expiryNoticeDue", () => {
  it("is due once a license is past expiresAt", () => {
    assert.equal(expiryNoticeDue(lic(), now), true);
  });

  it("is not due before expiry or after a successful send for this expiresAt", () => {
    assert.equal(expiryNoticeDue(lic({ expiresAt: new Date("2026-07-01T00:00:00.000Z") }), now), false);
    assert.equal(
      expiryNoticeDue(lic({ expiryNoticeStatus: "sent", expiryNoticeExpiresAt: expiredAt }), now),
      false,
    );
  });

  it("is due again after a failed send or after the expiry date is changed (renewal then re-expire)", () => {
    assert.equal(expiryNoticeDue(lic({ expiryNoticeStatus: "failed", expiryNoticeExpiresAt: expiredAt }), now), true);
    assert.equal(
      expiryNoticeDue(
        lic({
          expiryNoticeStatus: "sent",
          expiryNoticeExpiresAt: new Date("2025-01-01T00:00:00.000Z"),
        }),
        now,
      ),
      true,
    );
  });
});

describe("notifyExpiredLicenses", () => {
  it("emails organization owners and records sent status and timestamp", async () => {
    const { db, updates } = dbFor([lic()]);
    const mails: Array<{ to: string[]; subject: string }> = [];
    const result = await notifyExpiredLicenses(now, {
      db,
      send: async (message) => {
        mails.push(message);
        return { ok: true, providerMessageId: "re_expiry_1" };
      },
    });
    assert.equal(result.sent, 1);
    assert.equal(result.failed, 0);
    assert.deepEqual(mails[0]?.to, ["owner@demo.test"]);
    assert.match(mails[0]?.subject ?? "", /Booth A/);
    assert.equal(updates[0]?.data["expiryNoticeStatus"], "sent");
    assert.equal(updates[0]?.data["expiryNoticeSentAt"], now);
    assert.equal(updates[0]?.data["expiryNoticeExpiresAt"], expiredAt);
  });

  it("does not send a duplicate when a notice was already recorded for this expiresAt", async () => {
    const { db, updates } = dbFor([
      lic({ expiryNoticeStatus: "sent", expiryNoticeExpiresAt: expiredAt }),
    ]);
    let sends = 0;
    const result = await notifyExpiredLicenses(now, {
      db,
      send: async () => {
        sends += 1;
        return { ok: true, providerMessageId: null };
      },
    });
    assert.equal(result.skipped, 1);
    assert.equal(sends, 0);
    assert.equal(updates.length, 0);
  });

  it("retries a failed send and records the new attempt", async () => {
    const { db, updates } = dbFor([
      lic({ expiryNoticeStatus: "failed", expiryNoticeExpiresAt: expiredAt }),
    ]);
    const result = await notifyExpiredLicenses(now, {
      db,
      send: async () => ({ ok: true, providerMessageId: "re_retry" }),
    });
    assert.equal(result.sent, 1);
    assert.equal(updates[0]?.data["expiryNoticeStatus"], "sent");
    assert.equal(updates[0]?.data["expiryNoticeError"], null);
  });

  it("records failure without throwing so the next sweep can retry", async () => {
    const { db, updates } = dbFor([lic()]);
    const result = await notifyExpiredLicenses(now, {
      db,
      send: async () => ({ ok: false, error: "resend 500", retryable: true }),
    });
    assert.equal(result.failed, 1);
    assert.equal(updates[0]?.data["expiryNoticeStatus"], "failed");
    assert.equal(updates[0]?.data["expiryNoticeError"], "resend 500");
    assert.equal(updates[0]?.data["expiryNoticeAttemptedAt"], now);
  });

  it("uses the expiry notice message body for the bound organization", () => {
    const message = expiryNoticeMessage(lic());
    assert.match(message.text, /Demo Foto Studio/);
    assert.match(message.text, /keep running/);
  });
});

describe("admin renewal", () => {
  it("clears notice fields so a later expiry can notify again", () => {
    assert.equal(EXPIRY_NOTICE_RESET.expiryNoticeStatus, null);
    assert.equal(EXPIRY_NOTICE_RESET.expiryNoticeSentAt, null);
    assert.equal(EXPIRY_NOTICE_RESET.expiryNoticeExpiresAt, null);
  });
});
