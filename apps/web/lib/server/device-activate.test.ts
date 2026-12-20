import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Prisma, type License, type Photobox } from "@memori-abadi/database";
import { activateLicense, unbindLicensePhotobox, type ActivateDb } from "./device-activate";

function license(partial: Partial<License> & { photobox?: Photobox | null } = {}): License & { photobox: Photobox | null } {
  const { photobox = null, ...rest } = partial;
  return {
    id: "lic-1",
    organizationId: "org-1",
    label: "Booth A",
    keyHash: "hash",
    keyHint: "ABCDE",
    type: "LIFETIME",
    expiresAt: null,
    enabled: true,
    disabledReason: null,
    expiryNoticeStatus: null,
    expiryNoticeExpiresAt: null,
    expiryNoticeSentAt: null,
    expiryNoticeAttemptedAt: null,
    expiryNoticeError: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...rest,
    photobox,
  } as License & { photobox: Photobox | null };
}

function box(partial: Partial<Photobox> = {}): Photobox {
  return {
    id: "box-1",
    organizationId: "org-1",
    licenseId: "lic-1",
    name: "Booth A",
    location: null,
    hardwareId: "hw-aaa",
    tokenHash: "old-token-hash",
    appVersion: null,
    os: null,
    activatedAt: new Date(),
    lastSeenAt: null,
    lastHealth: null,
    connectionState: "ONLINE",
    connectionChangedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...partial,
  } as Photobox;
}

function depsFor(db: ActivateDb) {
  return {
    db,
    getSigning: () => ({ publicKeyPem: "PEM" }),
    signLeaseFor: () => "lease.sig",
    issueToken: () => "new-device-token",
  };
}

describe("activateLicense", () => {
  it("rejects disabled licenses before writing", async () => {
    const disabledDb: ActivateDb = {
      license: {
        findUnique: async () => license({ enabled: false, disabledReason: "off", photobox: null }),
      },
      photobox: {
        create: async () => {
          throw new Error("should not create");
        },
        updateMany: async () => ({ count: 0 }),
        findFirst: async () => null,
        findUniqueOrThrow: async () => box(),
      },
      auditLog: { create: async () => ({}) },
    };
    const disabled = await activateLicense({ keyHash: "h", hardwareId: "hw" }, depsFor(disabledDb));
    assert.equal(disabled.ok, false);
    if (!disabled.ok) assert.equal(disabled.code, "LICENSE_DISABLED");
  });

  it("activates an expired license without unbinding or dropping credentials", async () => {
    const bound = box({ hardwareId: "hw-aaa", tokenHash: "old-token-hash", licenseId: "lic-1" });
    const db: ActivateDb = {
      license: {
        findUnique: async () =>
          license({
            type: "EXPIRING",
            expiresAt: new Date("2000-01-01"),
            photobox: bound,
          }),
      },
      photobox: {
        create: async () => {
          throw new Error("must not create");
        },
        findFirst: async () => null,
        updateMany: async (args) => {
          assert.equal(args.where["id"], "box-1");
          assert.equal(args.where["licenseId"], "lic-1");
          return { count: 1 };
        },
        findUniqueOrThrow: async () => bound,
      },
      auditLog: { create: async () => ({}) },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-aaa" }, depsFor(db));
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.device.id, "box-1");
      assert.equal(result.deviceToken, "new-device-token");
      assert.equal(result.reactivated, true);
    }
  });

  it("first activation creates the photobox and returns a token only after success", async () => {
    let created = false;
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: null }) },
      photobox: {
        create: async ({ data }) => {
          created = true;
          return box({
            id: "box-new",
            licenseId: data["licenseId"] as string,
            hardwareId: data["hardwareId"] as string,
            tokenHash: data["tokenHash"] as string,
          });
        },
        updateMany: async () => ({ count: 0 }),
        findFirst: async () => null,
        findUniqueOrThrow: async () => box(),
      },
      auditLog: { create: async () => ({}) },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-1" }, depsFor(db));
    assert.equal(created, true);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.deviceToken, "new-device-token");
      assert.equal(result.reactivated, false);
    }
  });

  it("two simultaneous first activations: unique licenseId makes the loser LICENSE_IN_USE", async () => {
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: null }) },
      photobox: {
        create: async () => {
          throw new Prisma.PrismaClientKnownRequestError("unique", {
            code: "P2002",
            clientVersion: "test",
          });
        },
        updateMany: async () => ({ count: 0 }),
        findFirst: async () => null,
        findUniqueOrThrow: async () => box(),
      },
      auditLog: { create: async () => ({}) },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-1" }, depsFor(db));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "LICENSE_IN_USE");
  });

  it("two simultaneous re-activations: only updateMany count=1 wins a token", async () => {
    const bound = box({ hardwareId: "hw-aaa" });
    let calls = 0;
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: bound }) },
      photobox: {
        create: async () => bound,
        updateMany: async () => {
          calls += 1;
          return { count: calls === 1 ? 1 : 0 };
        },
        findFirst: async () => null,
        findUniqueOrThrow: async () => bound,
      },
      auditLog: { create: async () => ({}) },
    };
    const first = await activateLicense({ keyHash: "h", hardwareId: "hw-aaa" }, {
      ...depsFor(db),
      issueToken: () => "token-1",
    });
    const second = await activateLicense({ keyHash: "h", hardwareId: "hw-aaa" }, {
      ...depsFor(db),
      issueToken: () => "token-2",
    });
    assert.equal(first.ok, true);
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.code, "LICENSE_IN_USE");
  });

  it("activation racing with reset: conditional update fails and no token is issued", async () => {
    const bound = box({ hardwareId: "hw-aaa", licenseId: "lic-1" });
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: bound }) },
      photobox: {
        create: async () => bound,
        updateMany: async () => ({ count: 0 }), // reset cleared licenseId
        findFirst: async () => null,
        findUniqueOrThrow: async () => bound,
      },
      auditLog: {
        create: async () => {
          throw new Error("must not audit when update failed");
        },
      },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-aaa" }, depsFor(db));
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, "LICENSE_IN_USE");
  });

  it("reactivates an unbound photobox with the same hardwareId instead of creating a duplicate", async () => {
    const unbound = box({ licenseId: null, hardwareId: "hw-aaa", tokenHash: "old-token-hash" });
    let created = false;
    let rebound: { where: Record<string, unknown>; data: Record<string, unknown> } | undefined;
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: null }) },
      photobox: {
        create: async () => {
          created = true;
          return unbound;
        },
        findFirst: async ({ where }) => {
          assert.equal(where["hardwareId"], "hw-aaa");
          assert.equal(where["licenseId"], null);
          return unbound;
        },
        updateMany: async (args) => {
          rebound = args;
          return { count: 1 };
        },
        findUniqueOrThrow: async () => ({ ...unbound, licenseId: "lic-1", tokenHash: "hashed" }),
      },
      auditLog: { create: async () => ({}) },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-aaa" }, depsFor(db));
    assert.equal(created, false);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.reactivated, true);
      assert.equal(result.device.id, "box-1");
    }
    assert.equal(rebound?.where["id"], "box-1");
    assert.equal(rebound?.where["licenseId"], null);
    assert.equal(rebound?.data["licenseId"], "lic-1");
  });

  it("creates a new photobox when no unbound row exists for this hardware", async () => {
    let created = false;
    const db: ActivateDb = {
      license: { findUnique: async () => license({ photobox: null }) },
      photobox: {
        create: async ({ data }) => {
          created = true;
          return box({
            id: "box-new",
            licenseId: data["licenseId"] as string,
            hardwareId: data["hardwareId"] as string,
          });
        },
        findFirst: async () => null,
        updateMany: async () => ({ count: 0 }),
        findUniqueOrThrow: async () => box(),
      },
      auditLog: { create: async () => ({}) },
    };
    const result = await activateLicense({ keyHash: "h", hardwareId: "hw-other" }, depsFor(db));
    assert.equal(created, true);
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.reactivated, false);
  });
});

describe("unbindLicensePhotobox", () => {
  it("clears licenseId but keeps tokenHash so device identity survives", async () => {
    const updates: Array<{ where: Record<string, unknown>; data: Record<string, unknown> }> = [];
    const { unbound } = await unbindLicensePhotobox({
      licenseId: "lic-1",
      photoboxId: "box-1",
      db: {
        photobox: {
          updateMany: async (args) => {
            updates.push(args);
            return { count: 1 };
          },
        },
      },
    });
    assert.equal(unbound, true);
    assert.equal(updates[0]?.where["licenseId"], "lic-1");
    assert.equal(updates[0]?.data["licenseId"], null);
    assert.equal("tokenHash" in (updates[0]?.data ?? {}), false);
  });

  it("reset followed by old-token request: unbound returns false when already cleared", async () => {
    const { unbound } = await unbindLicensePhotobox({
      licenseId: "lic-1",
      photoboxId: "box-1",
      db: {
        photobox: {
          updateMany: async () => ({ count: 0 }),
        },
      },
    });
    assert.equal(unbound, false);
  });
});
