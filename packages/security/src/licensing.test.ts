import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  generateSigningKeyPair,
  loadPrivateKey,
  signLease,
  verifyLease,
  type LicenseLeasePayload,
} from "./licensing";

const now = new Date("2026-06-15T12:00:00.000Z");

function payload(partial: Partial<LicenseLeasePayload> = {}): LicenseLeasePayload {
  return {
    v: 1,
    licenseId: "lic-1",
    deviceId: "box-1",
    organizationId: "org-1",
    hardwareId: "hw-aaa",
    type: "LIFETIME",
    licenseExpiresAt: null,
    issuedAt: now.toISOString(),
    validUntil: "2026-06-16T12:00:00.000Z",
    ...partial,
  };
}

function pair() {
  const keys = generateSigningKeyPair();
  return { privateKey: loadPrivateKey(keys.privateKeyPem), publicKeyPem: keys.publicKeyPem };
}

describe("verifyLease", () => {
  it("accepts a valid signature and payload", () => {
    const { privateKey, publicKeyPem } = pair();
    const p = payload();
    const lease = signLease(p, privateKey);
    const got = verifyLease(lease, publicKeyPem, "hw-aaa", now);
    assert.deepEqual(got, p);
  });

  it("rejects an invalid signature", () => {
    const a = pair();
    const b = pair();
    const lease = signLease(payload(), a.privateKey);
    assert.equal(verifyLease(lease, b.publicKeyPem, "hw-aaa", now), null);
  });

  it("rejects a modified payload with the original signature", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(payload(), privateKey);
    const [body, signature] = lease.split(".");
    const json = JSON.parse(Buffer.from(body!, "base64url").toString("utf8")) as LicenseLeasePayload;
    json.licenseId = "lic-forged";
    const tampered = `${Buffer.from(JSON.stringify(json), "utf8").toString("base64url")}.${signature}`;
    assert.equal(verifyLease(tampered, publicKeyPem, "hw-aaa", now), null);
  });

  it("rejects a lease bound to a different hardwareId", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(payload({ hardwareId: "hw-aaa" }), privateKey);
    assert.equal(verifyLease(lease, publicKeyPem, "hw-other", now), null);
  });

  it("rejects an expired lease", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(payload({ validUntil: "2026-06-15T11:59:59.000Z" }), privateKey);
    assert.equal(verifyLease(lease, publicKeyPem, "hw-aaa", now), null);
  });

  it("treats validUntil equal to now as expired", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(payload({ validUntil: now.toISOString() }), privateKey);
    assert.equal(verifyLease(lease, publicKeyPem, "hw-aaa", now), null);
  });

  it("accepts a lease one millisecond after now", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(payload({ validUntil: "2026-06-15T12:00:00.001Z" }), privateKey);
    assert.ok(verifyLease(lease, publicKeyPem, "hw-aaa", now));
  });

  it("still verifies when licenseExpiresAt is in the past if validUntil is in the future", () => {
    const { privateKey, publicKeyPem } = pair();
    const lease = signLease(
      payload({ type: "EXPIRING", licenseExpiresAt: now.toISOString(), validUntil: "2026-06-16T12:00:00.000Z" }),
      privateKey,
    );
    const got = verifyLease(lease, publicKeyPem, "hw-aaa", now);
    assert.ok(got);
    assert.equal(got?.licenseExpiresAt, now.toISOString());
  });

  it("returns null for malformed input instead of throwing", () => {
    const { publicKeyPem } = pair();
    const cases = [
      "",
      "not-a-lease",
      "onlyonepart",
      "a.b.c",
      `${Buffer.from("{", "utf8").toString("base64url")}.sig`,
      `${Buffer.from("[]", "utf8").toString("base64url")}.sig`,
      `${Buffer.from("null", "utf8").toString("base64url")}.sig`,
      `${Buffer.from(JSON.stringify({ v: 2 }), "utf8").toString("base64url")}.aaaaaaaa`,
    ];
    for (const lease of cases) {
      assert.equal(verifyLease(lease, publicKeyPem, "hw-aaa", now), null);
    }
    assert.equal(verifyLease("a.b", "not-a-pem", "hw-aaa", now), null);
  });
});
