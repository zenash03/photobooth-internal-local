import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { heartbeatLicenseView, UNASSIGNED_LICENSE_STATE } from "./license-policy";

const now = new Date("2026-06-15T12:00:00.000Z");

describe("heartbeatLicenseView", () => {
  it("issues a lease while the license is assigned and active", () => {
    const active = heartbeatLicenseView(
      { type: "LIFETIME", expiresAt: null, enabled: true, disabledReason: null },
      now,
    );
    assert.equal(active.license.status, "active");
    assert.equal(active.issueLease, true);
  });

  it("returns disabled status with a lease so the booth stays operational", () => {
    const view = heartbeatLicenseView(
      { type: "LIFETIME", expiresAt: null, enabled: false, disabledReason: "Pembayaran tertunda" },
      now,
    );
    assert.equal(view.license.status, "disabled");
    assert.equal(view.license.message, "Pembayaran tertunda");
    assert.equal(view.issueLease, true);
  });

  it("returns expired status with a lease so the booth can show a warning and keep running", () => {
    const view = heartbeatLicenseView(
      { type: "EXPIRING", expiresAt: now, enabled: true, disabledReason: null },
      now,
    );
    assert.equal(view.license.status, "expired");
    assert.equal(view.issueLease, true);
    assert.match(view.license.message ?? "", /expired/);
  });

  it("returns the unassigned state and no lease when the device is unbound", () => {
    const view = heartbeatLicenseView(null, now);
    assert.deepEqual(view.license, UNASSIGNED_LICENSE_STATE);
    assert.equal(view.issueLease, false);
  });
});
