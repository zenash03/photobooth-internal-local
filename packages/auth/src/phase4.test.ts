import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { getPrisma } from "@memori-abadi/database";
import { isArgon2idHash } from "@memori-abadi/security";
import { bootstrapMemoriAbadiOrganization } from "./bootstrap";
import {
  MEMORIABADI_ORGANIZATION_NAME,
  MEMORIABADI_ORGANIZATION_SLUG,
  ORGANIZATION_MANAGEMENT_UI_ENABLED,
} from "./constants";
import { verifyUserCredentials } from "./credentials";
import {
  allowOAuthSignIn,
  disableAdapterUserCreation,
} from "./oauth-guard";
import {
  OrganizationAccessError,
  requireOrganizationMembership,
  resolveOrganizationForUser,
} from "./organization-access";
import { createOrganization } from "./organization";
import { provisionOrganizationAccount } from "./provision";
import { createCredentialsUser } from "./users";

const prisma = getPrisma();
const createdUserIds: string[] = [];
const createdOrganizationIds: string[] = [];

function uniqueEmail(): string {
  return `phase4-${randomUUID()}@example.com`;
}

after(async () => {
  if (createdOrganizationIds.length > 0) {
    await prisma.organization.deleteMany({
      where: { id: { in: createdOrganizationIds } },
    });
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({
      where: { id: { in: createdUserIds } },
    });
  }
  await prisma.$disconnect();
});

test("bootstrap creates one MemoriAbadi organization and OWNER membership", async () => {
  const email = uniqueEmail();
  const first = await bootstrapMemoriAbadiOrganization({
    ownerEmail: email,
    ownerPassword: "CorrectHorse1",
    ownerName: "Initial Owner",
  });

  assert.equal(first.ok, true);
  if (!first.ok) {
    return;
  }

  createdUserIds.push(first.owner.id);
  assert.equal(first.organization.slug, MEMORIABADI_ORGANIZATION_SLUG);
  if (first.organizationCreated) {
    assert.equal(first.organization.name, MEMORIABADI_ORGANIZATION_NAME);
  }
  assert.equal(first.membershipCreated, true);

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: first.owner.id,
        organizationId: first.organization.id,
      },
    },
  });
  assert.ok(membership);
  assert.equal(membership.role, "OWNER");

  const second = await bootstrapMemoriAbadiOrganization({
    ownerEmail: email,
    ownerPassword: "DifferentHorse1",
  });
  assert.equal(second.ok, true);
  if (!second.ok) {
    return;
  }

  assert.equal(second.organization.id, first.organization.id);
  assert.equal(second.organizationCreated, false);
  assert.equal(second.membershipCreated, false);
  assert.equal(second.ownerCreated, false);

  const orgCount = await prisma.organization.count({
    where: { slug: MEMORIABADI_ORGANIZATION_SLUG },
  });
  assert.equal(orgCount, 1);

  const stored = await prisma.user.findUniqueOrThrow({
    where: { id: first.owner.id },
    select: { passwordHash: true, name: true },
  });
  assert.ok(stored.passwordHash);
  assert.equal(isArgon2idHash(stored.passwordHash), true);
  assert.equal(stored.name, "Initial Owner");
});

test("bootstrap does not overwrite existing ownership", async () => {
  const originalOwner = await bootstrapMemoriAbadiOrganization({
    ownerEmail: uniqueEmail(),
    ownerPassword: "CorrectHorse1",
    ownerName: "Original",
  });
  assert.equal(originalOwner.ok, true);
  if (!originalOwner.ok) {
    return;
  }
  createdUserIds.push(originalOwner.owner.id);

  await prisma.organizationMember.update({
    where: {
      userId_organizationId: {
        userId: originalOwner.owner.id,
        organizationId: originalOwner.organization.id,
      },
    },
    data: { role: "ADMIN" },
  });

  const again = await bootstrapMemoriAbadiOrganization({
    ownerEmail: originalOwner.owner.email,
    ownerPassword: "CorrectHorse1",
  });
  assert.equal(again.ok, true);
  if (!again.ok) {
    return;
  }

  const membership = await prisma.organizationMember.findUniqueOrThrow({
    where: {
      userId_organizationId: {
        userId: originalOwner.owner.id,
        organizationId: originalOwner.organization.id,
      },
    },
  });
  assert.equal(membership.role, "ADMIN");
});

test("user without membership is denied organization resolution", async () => {
  const user = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
  });
  assert.equal(user.ok, true);
  if (!user.ok) {
    return;
  }
  createdUserIds.push(user.user.id);

  await assert.rejects(
    () => resolveOrganizationForUser(user.user.id),
    (error: unknown) =>
      error instanceof OrganizationAccessError && error.code === "not_member",
  );
});

test("user with one membership resolves that organization from the session user id", async () => {
  const owner = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
  });
  assert.equal(owner.ok, true);
  if (!owner.ok) {
    return;
  }
  createdUserIds.push(owner.user.id);

  const organization = await prisma.organization.create({
    data: {
      name: "Resolved Org",
      slug: `resolved-${randomUUID().slice(0, 8)}`,
    },
  });
  createdOrganizationIds.push(organization.id);
  await prisma.organizationMember.create({
    data: {
      userId: owner.user.id,
      organizationId: organization.id,
      role: "OPERATOR",
    },
  });

  const resolved = await resolveOrganizationForUser(owner.user.id);
  assert.equal(resolved.organization.id, organization.id);
  assert.equal(resolved.membership.role, "OPERATOR");
  assert.equal(resolved.membership.userId, owner.user.id);
});

test("unexpected multiple memberships fail safely", async () => {
  const owner = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
  });
  assert.equal(owner.ok, true);
  if (!owner.ok) {
    return;
  }
  createdUserIds.push(owner.user.id);

  const first = await prisma.organization.create({
    data: { name: "First", slug: `first-${randomUUID().slice(0, 8)}` },
  });
  const second = await prisma.organization.create({
    data: { name: "Second", slug: `second-${randomUUID().slice(0, 8)}` },
  });
  createdOrganizationIds.push(first.id, second.id);

  await prisma.organizationMember.create({
    data: {
      userId: owner.user.id,
      organizationId: first.id,
      role: "OWNER",
    },
  });
  await prisma.organizationMember.create({
    data: {
      userId: owner.user.id,
      organizationId: second.id,
      role: "ADMIN",
    },
  });

  await assert.rejects(
    () => resolveOrganizationForUser(owner.user.id),
    (error: unknown) =>
      error instanceof OrganizationAccessError &&
      error.code === "ambiguous_membership",
  );
});

test("provisioned credentials user can log in", async () => {
  const email = uniqueEmail();
  const created = await createCredentialsUser({
    email,
    password: "CorrectHorse1",
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    return;
  }
  createdUserIds.push(created.user.id);

  const valid = await verifyUserCredentials(email, "CorrectHorse1");
  assert.ok(valid);
  assert.equal(valid.id, created.user.id);
});

test("additional provisioned accounts cannot self-assign OWNER", async () => {
  const owner = await bootstrapMemoriAbadiOrganization({
    ownerEmail: uniqueEmail(),
    ownerPassword: "CorrectHorse1",
  });
  assert.equal(owner.ok, true);
  if (!owner.ok) {
    return;
  }
  createdUserIds.push(owner.owner.id);

  const provisioned = await provisionOrganizationAccount({
    email: uniqueEmail(),
    password: "CorrectHorse1",
    role: "OWNER",
  });
  assert.equal(provisioned.ok, false);
  if (!provisioned.ok) {
    assert.equal(provisioned.error, "owner_role_forbidden");
  }

  const viewer = await provisionOrganizationAccount({
    email: uniqueEmail(),
    password: "CorrectHorse1",
    role: "VIEWER",
  });
  assert.equal(viewer.ok, true);
  if (!viewer.ok) {
    return;
  }
  createdUserIds.push(viewer.user.id);
  assert.equal(viewer.membership.role, "VIEWER");
});

test("unknown Google profile cannot authenticate or create a user", async () => {
  const email = uniqueEmail();
  const allowed = await allowOAuthSignIn({ email });
  assert.equal(allowed, false);

  const adapter = disableAdapterUserCreation({
    async createUser() {
      return prisma.user.create({
        data: { email, name: "Should Not Exist" },
      });
    },
  });

  await assert.rejects(() => adapter.createUser());
  const stored = await prisma.user.findUnique({ where: { email } });
  assert.equal(stored, null);
});

test("provisioned Google user is allowed to authenticate", async () => {
  const email = uniqueEmail();
  const created = await createCredentialsUser({
    email,
    password: "CorrectHorse1",
  });
  assert.equal(created.ok, true);
  if (!created.ok) {
    return;
  }
  createdUserIds.push(created.user.id);

  const allowed = await allowOAuthSignIn({ email });
  assert.equal(allowed, true);
});

test("users cannot create an organization through the public API", async () => {
  const created = await createOrganization({
    actorUserId: randomUUID(),
    name: "Forbidden Org",
    slug: "forbidden-org",
  });
  assert.equal(created.ok, false);
  if (!created.ok) {
    assert.equal(created.error, "disabled");
  }
});

test("organization management UI remains disabled for this deployment", () => {
  assert.equal(ORGANIZATION_MANAGEMENT_UI_ENABLED, false);
});

test("client-supplied organization id still requires membership", async () => {
  const user = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
  });
  assert.equal(user.ok, true);
  if (!user.ok) {
    return;
  }
  createdUserIds.push(user.user.id);

  const organization = await prisma.organization.create({
    data: {
      name: "Other Org",
      slug: `other-${randomUUID().slice(0, 8)}`,
    },
  });
  createdOrganizationIds.push(organization.id);

  await assert.rejects(
    () => requireOrganizationMembership(user.user.id, organization.id),
    (error: unknown) =>
      error instanceof OrganizationAccessError && error.code === "not_member",
  );
});
