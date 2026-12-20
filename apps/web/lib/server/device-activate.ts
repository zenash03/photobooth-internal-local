import { Prisma, getPrisma, type License, type Photobox } from "@memori-abadi/database";
import { randomToken, sha256 } from "@memori-abadi/security";

export type ActivateInput = {
  keyHash: string;
  hardwareId: string;
  deviceName?: string | null | undefined;
  appVersion?: string | null | undefined;
  os?: string | null | undefined;
};

export type ActivateSuccess = {
  ok: true;
  device: Photobox;
  deviceToken: string;
  license: License;
  reactivated: boolean;
  lease: string;
  leasePublicKey: string;
};

export type ActivateFailure = {
  ok: false;
  status: number;
  code:
    | "LICENSE_NOT_FOUND"
    | "LICENSE_DISABLED"
    | "LICENSE_EXPIRED"
    | "LICENSE_IN_USE"
    | "SERVER_MISCONFIGURED";
  message: string;
};

export type ActivateResult = ActivateSuccess | ActivateFailure;

export type ActivateDb = {
  license: {
    findUnique: (args: {
      where: { keyHash: string };
      include: { photobox: true };
    }) => Promise<(License & { photobox: Photobox | null }) | null>;
  };
  photobox: {
    create: (args: { data: Record<string, unknown> }) => Promise<Photobox>;
    updateMany: (args: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
    findFirst: (args: {
      where: Record<string, unknown>;
      orderBy?: Record<string, unknown>;
    }) => Promise<Photobox | null>;
    findUniqueOrThrow: (args: { where: { id: string } }) => Promise<Photobox>;
  };
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
};

export type ActivateDeps = {
  db?: ActivateDb;
  now?: Date;
  issueToken?: () => string;
  getSigning?: () => { publicKeyPem: string };
  signLeaseFor?: (license: License, device: Photobox, now: Date) => string;
};

function fail(
  status: ActivateFailure["status"],
  code: ActivateFailure["code"],
  message: string,
): ActivateFailure {
  return { ok: false, status, code, message };
}

/** Local copy of license gate checks so this module stays importable from unit tests. */
function licenseGate(
  license: Pick<License, "type" | "expiresAt" | "enabled" | "disabledReason">,
): ActivateFailure | null {
  if (!license.enabled) {
    return fail(403, "LICENSE_DISABLED", license.disabledReason || "This license has been turned off. Please contact your provider.");
  }
  return null;
}

/**
 * Bind or re-bind a license to a PC. Re-activation uses a conditional update so a concurrent
 * reset (licenseId cleared) cannot be overwritten. Token is issued only after a successful write.
 */
export async function activateLicense(
  input: ActivateInput,
  deps: ActivateDeps = {},
): Promise<ActivateResult> {
  let signing: { publicKeyPem: string };
  let signLeaseFor: (license: License, device: Photobox, now: Date) => string;
  try {
    if (deps.getSigning && deps.signLeaseFor) {
      signing = deps.getSigning();
      signLeaseFor = deps.signLeaseFor;
    } else {
      const { getLeaseSigningKey } = await import("./config");
      const { issueLease } = await import("./licenses");
      signing = getLeaseSigningKey();
      signLeaseFor = issueLease;
    }
  } catch {
    return fail(500, "SERVER_MISCONFIGURED", "License signing is not configured");
  }

  const db = (deps.db ?? getPrisma()) as ActivateDb;
  const now = deps.now ?? new Date();
  const issueToken = deps.issueToken ?? randomToken;

  const license = await db.license.findUnique({
    where: { keyHash: input.keyHash },
    include: { photobox: true },
  });
  if (!license) return fail(404, "LICENSE_NOT_FOUND", "License key not recognised");

  const blocked = licenseGate(license);
  if (blocked) return blocked;

  if (license.photobox && license.photobox.hardwareId !== input.hardwareId) {
    return fail(
      409,
      "LICENSE_IN_USE",
      "This license is already active on another PC. Ask your provider to reset it.",
    );
  }

  const deviceToken = issueToken();
  const tokenHash = sha256(deviceToken);
  const details = {
    tokenHash,
    appVersion: input.appVersion ?? null,
    os: input.os ?? null,
    lastSeenAt: now,
    activatedAt: now,
  };

  let device: Photobox;
  let reactivated = false;

  try {
    if (license.photobox) {
      const updated = await db.photobox.updateMany({
        where: {
          id: license.photobox.id,
          licenseId: license.id,
          hardwareId: input.hardwareId,
        },
        data: {
          ...details,
          ...(input.deviceName ? { name: input.deviceName } : {}),
        },
      });
      if (updated.count !== 1) {
        // Reset raced us, or the row disappeared. Do not return a token.
        return fail(
          409,
          "LICENSE_IN_USE",
          "This license is already active on another PC. Ask your provider to reset it.",
        );
      }
      device = await db.photobox.findUniqueOrThrow({ where: { id: license.photobox.id } });
      reactivated = true;
    } else {
      const reusable = await db.photobox.findFirst({
        where: {
          organizationId: license.organizationId,
          hardwareId: input.hardwareId,
          licenseId: null,
        },
        orderBy: { lastSeenAt: "desc" },
      });
      if (reusable) {
        const rebound = await db.photobox.updateMany({
          where: {
            id: reusable.id,
            licenseId: null,
            hardwareId: input.hardwareId,
          },
          data: {
            ...details,
            licenseId: license.id,
            ...(input.deviceName ? { name: input.deviceName } : {}),
          },
        });
        if (rebound.count !== 1) {
          return fail(
            409,
            "LICENSE_IN_USE",
            "This license is already active on another PC. Ask your provider to reset it.",
          );
        }
        device = await db.photobox.findUniqueOrThrow({ where: { id: reusable.id } });
        reactivated = true;
      } else {
        device = await db.photobox.create({
          data: {
            ...details,
            organizationId: license.organizationId,
            licenseId: license.id,
            hardwareId: input.hardwareId,
            name: input.deviceName ?? license.label,
          },
        });
      }
    }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return fail(409, "LICENSE_IN_USE", "This license is already active on another PC.");
    }
    throw err;
  }

  await db.auditLog.create({
    data: {
      organizationId: license.organizationId,
      action: reactivated ? "license.reactivated" : "license.activated",
      targetType: "License",
      targetId: license.id,
      details: {
        photoboxId: device.id,
        hardwareId: input.hardwareId,
        appVersion: input.appVersion ?? null,
      },
    },
  });

  return {
    ok: true,
    device,
    deviceToken,
    license,
    reactivated,
    lease: signLeaseFor(license, device, now),
    leasePublicKey: signing.publicKeyPem,
  };
}

/**
 * Unbind a license from its PC without destroying device identity or credentials.
 * The booth can still heartbeat and send logs; licensed features stay off until a key is assigned again.
 */
export async function unbindLicensePhotobox(opts: {
  licenseId: string;
  photoboxId: string;
  db?: {
    photobox: {
      updateMany: (args: {
        where: Record<string, unknown>;
        data: Record<string, unknown>;
      }) => Promise<{ count: number }>;
    };
  };
}): Promise<{ unbound: boolean }> {
  const db = opts.db ?? getPrisma();
  const result = await db.photobox.updateMany({
    where: { id: opts.photoboxId, licenseId: opts.licenseId },
    data: { licenseId: null },
  });
  return { unbound: result.count === 1 };
}
