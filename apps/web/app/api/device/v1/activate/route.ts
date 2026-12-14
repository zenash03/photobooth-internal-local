import {
  HEARTBEAT_INTERVAL_SECONDS,
  activateRequestSchema,
  type ActivateResponse,
} from "@snap2snap/contracts";
import { Prisma, getDb } from "@snap2snap/database";
import { hashLicenseKey, randomToken, sha256 } from "@snap2snap/security";
import { getLeaseSigningKey } from "@/lib/server/config";
import { deviceError, deviceJson, parseBody } from "@/lib/server/device-api";
import { issueLease, licenseState } from "@/lib/server/licenses";

/**
 * Activate a license key on a booth PC. The first activation binds the license to the PC's
 * hardwareId; activating again from the same PC (reinstall) issues a new device token.
 */
export async function POST(request: Request): Promise<Response> {
  const parsed = await parseBody(request, activateRequestSchema);
  if ("response" in parsed) return parsed.response;
  const input = parsed.data;

  const keyHash = hashLicenseKey(input.licenseKey);
  if (!keyHash) return deviceError(404, "LICENSE_NOT_FOUND", "License key not recognised");

  let signing;
  try {
    signing = getLeaseSigningKey();
  } catch {
    return deviceError(500, "SERVER_MISCONFIGURED", "License signing is not configured");
  }

  const db = getDb();
  const license = await db.license.findUnique({ where: { keyHash }, include: { device: true } });
  if (!license) return deviceError(404, "LICENSE_NOT_FOUND", "License key not recognised");

  const state = licenseState(license);
  if (state.status === "disabled") return deviceError(403, "LICENSE_DISABLED", state.message ?? "License disabled");
  if (state.status === "expired") return deviceError(403, "LICENSE_EXPIRED", state.message ?? "License expired");

  if (license.device && license.device.hardwareId !== input.hardwareId) {
    return deviceError(409, "LICENSE_IN_USE", "This license is already active on another PC. Ask your provider to reset it.");
  }

  const deviceToken = randomToken();
  const details = {
    tokenHash: sha256(deviceToken),
    appVersion: input.appVersion ?? null,
    os: input.os ?? null,
    lastSeenAt: new Date(),
  };

  let device;
  try {
    device = license.device
      ? await db.device.update({
          where: { id: license.device.id },
          data: { ...details, ...(input.deviceName ? { name: input.deviceName } : {}) },
        })
      : await db.device.create({
          data: {
            ...details,
            organizationId: license.organizationId,
            licenseId: license.id,
            hardwareId: input.hardwareId,
            name: input.deviceName ?? license.label,
          },
        });
  } catch (err) {
    // Two PCs racing to activate the same key: the unique licenseId lets only one win.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return deviceError(409, "LICENSE_IN_USE", "This license is already active on another PC.");
    }
    throw err;
  }

  await db.auditLog.create({
    data: {
      organizationId: license.organizationId,
      action: license.device ? "license.reactivated" : "license.activated",
      targetType: "License",
      targetId: license.id,
      details: { deviceId: device.id, hardwareId: input.hardwareId, appVersion: input.appVersion ?? null },
    },
  });

  const body: ActivateResponse = {
    deviceId: device.id,
    deviceToken,
    license: state,
    lease: issueLease(license, device),
    leasePublicKey: signing.publicKeyPem,
    heartbeatIntervalSeconds: HEARTBEAT_INTERVAL_SECONDS,
  };
  return deviceJson(body, 201);
}
