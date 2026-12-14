import "server-only";
import { OFFLINE_GRACE_HOURS, type LicenseState } from "@snap2snap/contracts";
import type { Photobox, License } from "@snap2snap/database";
import { signLease } from "@snap2snap/security";
import { getLeaseSigningKey } from "./config";

export function isExpired(license: Pick<License, "type" | "expiresAt">, now = new Date()): boolean {
  return license.type === "EXPIRING" && license.expiresAt !== null && license.expiresAt <= now;
}

export function licenseState(
  license: Pick<License, "type" | "expiresAt" | "enabled" | "disabledReason">,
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
    return { ...base, status: "expired", message: "This license has expired. Please contact your provider." };
  }
  return { ...base, status: "active", message: null };
}

/** Signed lease letting the app run offline for OFFLINE_GRACE_HOURS (never past the license end). */
export function issueLease(license: License, device: Photobox, now = new Date()): string {
  const graceEnd = new Date(now.getTime() + OFFLINE_GRACE_HOURS * 3600_000);
  const validUntil =
    license.type === "EXPIRING" && license.expiresAt && license.expiresAt < graceEnd ? license.expiresAt : graceEnd;
  return signLease(
    {
      v: 1,
      licenseId: license.id,
      deviceId: device.id,
      organizationId: license.organizationId,
      hardwareId: device.hardwareId,
      type: license.type,
      licenseExpiresAt: license.expiresAt?.toISOString() ?? null,
      issuedAt: now.toISOString(),
      validUntil: validUntil.toISOString(),
    },
    getLeaseSigningKey().privateKey,
  );
}
