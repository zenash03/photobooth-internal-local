import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { leadInput, normalizePhone, trialEnd, welcomeMessage, whatsappUrl } from "./partner-lead";
import { leadMessage, leadRecipients } from "./server/lead-notice";

const good = { name: " Rina  Putri ", business: "Kilat Foto", phone: "0812-3456-7890", email: "Rina@Example.test", city: "Bandung", booths: "1", note: "" };

describe("partner lead form", () => {
  it("reads the ways people write a phone number", () => {
    for (const p of ["081234567890", "0812 3456 7890", "+62 812-3456-7890", "6281234567890", "81234567890", "+62 0812 3456 7890"]) {
      assert.equal(normalizePhone(p), "6281234567890", p);
    }
    assert.equal(normalizePhone("+65 9123 4567"), "6591234567");
    for (const p of ["", "0812", "call me", "081234567890 ext 4", "+0812345678901"]) assert.equal(normalizePhone(p), null, p);
  });

  it("cleans good input and names the bad field", () => {
    const ok = leadInput.parse(good);
    assert.deepEqual([ok.name, ok.phone, ok.email], ["Rina Putri", "6281234567890", "rina@example.test"]);
    for (const [field, value] of [["name", " "], ["phone", "12"], ["email", "nope"], ["booths", "99"], ["note", "x".repeat(1001)]] as const) {
      const r = leadInput.safeParse({ ...good, [field]: value });
      assert.equal(r.success ? null : r.error.issues[0]?.path[0], field);
    }
  });
});

describe("approving a partner", () => {
  it("ends the trial at the end of a Jakarta day", () => {
    assert.equal(trialEnd(14, new Date("2027-01-02T10:00:00Z")).toISOString(), "2027-01-16T16:59:59.000Z");
    // 18:00 UTC is already the next day in Jakarta.
    assert.equal(trialEnd(14, new Date("2027-01-02T18:00:00Z")).toISOString(), "2027-01-17T16:59:59.000Z");
  });

  it("writes the message in their language, with the key only when there is a trial", () => {
    const base = { name: "Rina", businessName: "Kilat Foto", email: "rina@example.test", invitationUrl: "https://x.test/i?token=abc" };
    const trial = { key: "KEY-1", days: 14, endsAt: new Date("2027-01-16T16:59:59Z") };
    const id = welcomeMessage({ ...base, locale: "id", trial });
    assert.match(id, /Halo Rina/);
    assert.match(id, /16 Januari 2027/);
    assert.match(id, /KEY-1/);
    const en = welcomeMessage({ ...base, locale: "en", trial: null });
    assert.match(en, /token=abc/);
    assert.doesNotMatch(en, /trial|key/i);
    assert.equal(new URL(whatsappUrl("628", id)).searchParams.get("text"), id);
  });
});

describe("telling the team", () => {
  it("uses the configured addresses, else the platform admins", () => {
    assert.deepEqual(leadRecipients(" a@x.test, b@x.test ,a@x.test", ["admin@x.test"]), ["a@x.test", "b@x.test"]);
    assert.deepEqual(leadRecipients("", ["admin@x.test"]), ["admin@x.test"]);
  });

  it("puts what matters in the email", () => {
    const m = leadMessage({ name: "Rina", businessName: "Kilat Foto", phone: "6281", email: "r@x.test", city: "Bandung", booths: "1", note: null }, ["a@x.test"], null);
    assert.equal(m.subject, "New partner request: Kilat Foto, Bandung");
    assert.match(m.text, /wa\.me\/6281/);
    assert.doesNotMatch(m.text, /null|Answer it/);
  });
});
