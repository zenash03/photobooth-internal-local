import { type LicenseState } from "@memori-abadi/contracts";

export function isExpired(license: { type: "LIFETIME" | "EXPIRING"; expiresAt: Date | null }, now = new Date()): boolean {
  return license.type === "EXPIRING" && license.expiresAt !== null && license.expiresAt <= now;
}

export function licenseState(
  license: {
    type: "LIFETIME" | "EXPIRING";
    expiresAt: Date | null;
    enabled: boolean;
    disabledReason: string | null;
  },
  now = new Date(),
): LicenseState {
  const base = { type: license.type, expiresAt: license.expiresAt?.toISOString() ?? null };
  if (!license.enabled) {
    return {
      ...base,
      status: "disabled",
      message: license.disabledReason || "This license has been turned off. Please contact your provider.",
    };
  }
  if (isExpired(license, now)) {
    return {
      ...base,
      status: "expired",
      message: "This license has expired. Please contact your provider to renew. The booth can keep running.",
    };
  }
  return { ...base, status: "active", message: null };
}

/** Heartbeat/logs still authenticate; Booth blocks new licensed sessions until a license is assigned. */
export const UNASSIGNED_LICENSE_STATE: LicenseState = {
  status: "disabled",
  type: "LIFETIME",
  expiresAt: null,
  message: "This photobox has no license assigned. Local sessions can continue; licensed features stay off until a license is assigned.",
};

/**
 * Heartbeat body: issue a lease whenever a license is still bound.
 * `status` (active | expired | disabled) is the warning/entitlement signal.
 * `lease: null` only when the device is unbound — not when the license expired.
 */
export function heartbeatLicenseView(
  license: {
    type: "LIFETIME" | "EXPIRING";
    expiresAt: Date | null;
    enabled: boolean;
    disabledReason: string | null;
  } | null,
  now = new Date(),
): { license: LicenseState; issueLease: boolean } {
  if (!license) return { license: UNASSIGNED_LICENSE_STATE, issueLease: false };
  return { license: licenseState(license, now), issueLease: true };
}
