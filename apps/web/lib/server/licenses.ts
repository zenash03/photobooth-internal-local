import "server-only";
import { OFFLINE_GRACE_HOURS } from "@memori-abadi/contracts";
import type { Photobox, License } from "@memori-abadi/database";
import { signLease } from "@memori-abadi/security";
import { getLeaseSigningKey } from "./config";

export { heartbeatLicenseView, isExpired, licenseState, UNASSIGNED_LICENSE_STATE } from "./license-policy";

/** Signed lease letting the app run offline for OFFLINE_GRACE_HOURS. Not capped at licenseExpiresAt. */
export function issueLease(license: License, device: Photobox, now = new Date()): string {
  const validUntil = new Date(now.getTime() + OFFLINE_GRACE_HOURS * 3600_000);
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
