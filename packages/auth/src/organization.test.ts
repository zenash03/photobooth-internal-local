import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { getPrisma } from "@memori-abadi/database";
import {
  OrganizationAccessError,
  requireOrganizationMembership,
  requireOrganizationPermission,
  requireOrganizationRole,
} from "./organization-access";
import { OrganizationPermission } from "./organization-permissions";
import {
  changeOrganizationMemberRole,
  createOrganization,
  getOrganizationForUser,
  listOrganizationMembers,
  listOrganizationsForUser,
  removeOrganizationMember,
  updateOrganizationSettings,
} from "./organization";
import { createCredentialsUser } from "./users";

const prisma = getPrisma();
const createdUserIds: string[] = [];
const createdOrganizationIds: string[] = [];

function uniqueEmail(): string {
  return `task4-${randomUUID()}@example.com`;
}

function uniqueSlug(prefix = "org"): string {
  return `${prefix}-${randomUUID().slice(0, 8)}`;
}

async function registerTrackedUser(name: string) {
  const result = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
    name,
  });
  assert.equal(result.ok, true);
  if (!result.ok) {
    throw new Error("failed to provision user");
  }
  createdUserIds.push(result.user.id);
  return result.user;
}

async function createTrackedOrganization(actorUserId: string, name: string) {
  const organization = await prisma.organization.create({
    data: {
      name,
      slug: uniqueSlug(),
    },
    select: { id: true, name: true, slug: true },
  });
  createdOrganizationIds.push(organization.id);
  await prisma.organizationMember.create({
    data: {
      userId: actorUserId,
      organizationId: organization.id,
      role: "OWNER",
    },
  });
  return organization;
}

async function addMember(
  organizationId: string,
  userId: string,
  role: "OWNER" | "ADMIN" | "OPERATOR" | "VIEWER",
) {
  return prisma.organizationMember.create({
    data: { organizationId, userId, role },
    select: { id: true, userId: true, role: true },
  });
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

test("public organization creation is disabled", async () => {
  const owner = await registerTrackedUser("Owner");
  const before = await prisma.organization.count();
  const created = await createOrganization({
    actorUserId: owner.id,
    name: "Acme Booths",
    slug: uniqueSlug(),
  });

  assert.equal(created.ok, false);
  if (!created.ok) {
    assert.equal(created.error, "disabled");
  }
  assert.equal(await prisma.organization.count(), before);
});

test("user can belong to multiple organizations", async () => {
  const owner = await registerTrackedUser("Multi Owner");
  const first = await createTrackedOrganization(owner.id, "First Org");
  const second = await createTrackedOrganization(owner.id, "Second Org");

  const organizations = await listOrganizationsForUser(owner.id);
  const ids = organizations.map((organization) => organization.id);
  assert.equal(ids.includes(first.id), true);
  assert.equal(ids.includes(second.id), true);
});

test("user cannot access an organization without membership", async () => {
  const owner = await registerTrackedUser("Tenant A Owner");
  const stranger = await registerTrackedUser("Tenant B User");
  const organization = await createTrackedOrganization(owner.id, "Tenant A");

  const details = await getOrganizationForUser(stranger.id, organization.id);
  assert.equal(details.ok, false);
  if (!details.ok) {
    assert.equal(details.error, "not_member");
  }

  const members = await listOrganizationMembers(stranger.id, organization.id);
  assert.equal(members.ok, false);
  if (!members.ok) {
    assert.equal(members.error, "not_member");
  }

  await assert.rejects(
    () => requireOrganizationMembership(stranger.id, organization.id),
    (error: unknown) =>
      error instanceof OrganizationAccessError && error.code === "not_member",
  );
});

test("VIEWER cannot modify organization settings", async () => {
  const owner = await registerTrackedUser("Settings Owner");
  const viewer = await registerTrackedUser("Settings Viewer");
  const organization = await createTrackedOrganization(owner.id, "Settings Org");
  await addMember(organization.id, viewer.id, "VIEWER");

  const result = await updateOrganizationSettings({
    actorUserId: viewer.id,
    organizationId: organization.id,
    name: "Hacked Name",
    slug: uniqueSlug("hacked"),
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error, "forbidden");
  }

  const stored = await prisma.organization.findUniqueOrThrow({
    where: { id: organization.id },
  });
  assert.equal(stored.name, "Settings Org");
});

test("OPERATOR cannot manage members", async () => {
  const owner = await registerTrackedUser("Ops Owner");
  const operator = await registerTrackedUser("Ops Operator");
  const viewer = await registerTrackedUser("Ops Viewer");
  const organization = await createTrackedOrganization(owner.id, "Ops Org");
  const operatorMember = await addMember(
    organization.id,
    operator.id,
    "OPERATOR",
  );
  const viewerMember = await addMember(organization.id, viewer.id, "VIEWER");

  await assert.rejects(
    () =>
      requireOrganizationPermission(
        operator.id,
        organization.id,
        OrganizationPermission.MANAGE_MEMBERS,
      ),
    (error: unknown) =>
      error instanceof OrganizationAccessError && error.code === "forbidden",
  );

  const roleChange = await changeOrganizationMemberRole({
    actorUserId: operator.id,
    organizationId: organization.id,
    memberId: viewerMember.id,
    role: "ADMIN",
  });
  assert.equal(roleChange.ok, false);
  if (!roleChange.ok) {
    assert.equal(roleChange.error, "forbidden");
  }

  const removal = await removeOrganizationMember({
    actorUserId: operator.id,
    organizationId: organization.id,
    memberId: viewerMember.id,
  });
  assert.equal(removal.ok, false);
  if (!removal.ok) {
    assert.equal(removal.error, "forbidden");
  }

  const selfRemoval = await removeOrganizationMember({
    actorUserId: operator.id,
    organizationId: organization.id,
    memberId: operatorMember.id,
  });
  assert.equal(selfRemoval.ok, false);
});

test("ADMIN cannot remove or demote OWNER", async () => {
  const owner = await registerTrackedUser("Admin Guard Owner");
  const admin = await registerTrackedUser("Admin Guard Admin");
  const organization = await createTrackedOrganization(
    owner.id,
    "Admin Guard Org",
  );
  await addMember(organization.id, admin.id, "ADMIN");

  const ownerMembership = await prisma.organizationMember.findUniqueOrThrow({
    where: {
      userId_organizationId: {
        userId: owner.id,
        organizationId: organization.id,
      },
    },
  });

  const demote = await changeOrganizationMemberRole({
    actorUserId: admin.id,
    organizationId: organization.id,
    memberId: ownerMembership.id,
    role: "ADMIN",
  });
  assert.equal(demote.ok, false);
  if (!demote.ok) {
    assert.equal(demote.error, "forbidden");
  }

  const removal = await removeOrganizationMember({
    actorUserId: admin.id,
    organizationId: organization.id,
    memberId: ownerMembership.id,
  });
  assert.equal(removal.ok, false);
  if (!removal.ok) {
    assert.equal(removal.error, "forbidden");
  }

  await assert.rejects(
    () => requireOrganizationRole(admin.id, organization.id, ["OWNER"]),
    (error: unknown) =>
      error instanceof OrganizationAccessError && error.code === "forbidden",
  );
});

test("OWNER can manage organization membership", async () => {
  const owner = await registerTrackedUser("Manage Owner");
  const member = await registerTrackedUser("Manage Member");
  const organization = await createTrackedOrganization(owner.id, "Manage Org");
  const membership = await addMember(organization.id, member.id, "VIEWER");

  const promoted = await changeOrganizationMemberRole({
    actorUserId: owner.id,
    organizationId: organization.id,
    memberId: membership.id,
    role: "ADMIN",
  });
  assert.equal(promoted.ok, true);
  if (promoted.ok) {
    assert.equal(promoted.member.role, "ADMIN");
  }

  const members = await listOrganizationMembers(owner.id, organization.id);
  assert.equal(members.ok, true);
  if (members.ok) {
    assert.equal(members.members.length, 2);
  }

  const removed = await removeOrganizationMember({
    actorUserId: owner.id,
    organizationId: organization.id,
    memberId: membership.id,
  });
  assert.equal(removed.ok, true);

  const remaining = await prisma.organizationMember.findUnique({
    where: { id: membership.id },
  });
  assert.equal(remaining, null);
});

test("a user cannot change another organization's membership", async () => {
  const ownerA = await registerTrackedUser("Owner A");
  const ownerB = await registerTrackedUser("Owner B");
  const memberB = await registerTrackedUser("Member B");
  const orgA = await createTrackedOrganization(ownerA.id, "Org A");
  const orgB = await createTrackedOrganization(ownerB.id, "Org B");
  const memberBRecord = await addMember(orgB.id, memberB.id, "VIEWER");

  const roleChange = await changeOrganizationMemberRole({
    actorUserId: ownerA.id,
    organizationId: orgB.id,
    memberId: memberBRecord.id,
    role: "ADMIN",
  });
  assert.equal(roleChange.ok, false);
  if (!roleChange.ok) {
    assert.equal(roleChange.error, "not_member");
  }

  const spoofed = await changeOrganizationMemberRole({
    actorUserId: ownerA.id,
    organizationId: orgA.id,
    memberId: memberBRecord.id,
    role: "ADMIN",
  });
  assert.equal(spoofed.ok, false);
  if (!spoofed.ok) {
    assert.equal(spoofed.error, "not_found");
  }

  const stored = await prisma.organizationMember.findUniqueOrThrow({
    where: { id: memberBRecord.id },
  });
  assert.equal(stored.role, "VIEWER");
  assert.equal(stored.organizationId, orgB.id);
});

test("client-supplied organizationId cannot bypass membership checks", async () => {
  const ownerA = await registerTrackedUser("Bypass Owner A");
  const ownerB = await registerTrackedUser("Bypass Owner B");
  const orgA = await createTrackedOrganization(ownerA.id, "Bypass A");
  const orgB = await createTrackedOrganization(ownerB.id, "Bypass B");

  const details = await getOrganizationForUser(ownerA.id, orgB.id);
  assert.equal(details.ok, false);
  if (!details.ok) {
    assert.equal(details.error, "not_member");
  }

  const settings = await updateOrganizationSettings({
    actorUserId: ownerA.id,
    organizationId: orgB.id,
    name: "Hijacked",
    slug: uniqueSlug("hijack"),
  });
  assert.equal(settings.ok, false);
  if (!settings.ok) {
    assert.equal(settings.error, "not_member");
  }

  const stored = await prisma.organization.findUniqueOrThrow({
    where: { id: orgB.id },
  });
  assert.equal(stored.name, "Bypass B");
  assert.equal(orgA.slug !== stored.slug, true);
});
