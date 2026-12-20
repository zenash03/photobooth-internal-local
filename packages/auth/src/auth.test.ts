import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { getPrisma } from "@memori-abadi/database";
import { isArgon2idHash } from "@memori-abadi/security";
import { verifyUserCredentials } from "./credentials";
import { registerUser } from "./register";
import { createCredentialsUser } from "./users";

const prisma = getPrisma();
const createdUserIds: string[] = [];
const createdOrganizationIds: string[] = [];

function uniqueEmail(): string {
  return `task3-${randomUUID()}@example.com`;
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

test("provisioned credentials user stores an Argon2id password hash", async () => {
  const email = uniqueEmail();
  const result = await createCredentialsUser({
    email,
    password: "CorrectHorse1",
    name: "Ada",
  });

  assert.equal(result.ok, true);
  if (!result.ok) {
    return;
  }

  createdUserIds.push(result.user.id);
  assert.equal(result.user.email, email);
  assert.equal("passwordHash" in result.user, false);

  const stored = await prisma.user.findUnique({
    where: { id: result.user.id },
    select: { passwordHash: true },
  });
  assert.ok(stored?.passwordHash);
  assert.equal(isArgon2idHash(stored.passwordHash), true);
});

test("public registration is rejected and does not create a user", async () => {
  const email = uniqueEmail();
  const result = await registerUser({
    email,
    password: "CorrectHorse1",
    name: "Ada",
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.error, "registration_disabled");
  }

  const stored = await prisma.user.findUnique({
    where: { email },
  });
  assert.equal(stored, null);
});

test("accepts the correct password and rejects an incorrect password", async () => {
  const email = uniqueEmail();
  const result = await createCredentialsUser({
    email,
    password: "CorrectHorse1",
  });
  assert.equal(result.ok, true);
  if (!result.ok) {
    return;
  }
  createdUserIds.push(result.user.id);

  const valid = await verifyUserCredentials(email, "CorrectHorse1");
  assert.ok(valid);
  assert.equal(valid.id, result.user.id);
  assert.equal("passwordHash" in valid, false);

  const invalid = await verifyUserCredentials(email, "WrongHorse1");
  assert.equal(invalid, null);
});

test("does not overwrite an existing password hash when provisioning again", async () => {
  const email = uniqueEmail();
  const first = await createCredentialsUser({
    email: email.toUpperCase(),
    password: "CorrectHorse1",
  });
  assert.equal(first.ok, true);
  if (!first.ok) {
    return;
  }
  createdUserIds.push(first.user.id);

  const storedBefore = await prisma.user.findUniqueOrThrow({
    where: { id: first.user.id },
    select: { passwordHash: true },
  });

  const second = await createCredentialsUser({
    email,
    password: "DifferentHorse1",
  });
  assert.equal(second.ok, true);
  if (second.ok) {
    assert.equal(second.created, false);
  }

  const storedAfter = await prisma.user.findUniqueOrThrow({
    where: { id: first.user.id },
    select: { passwordHash: true },
  });
  assert.equal(storedAfter.passwordHash, storedBefore.passwordHash);
});

test("rejects credentials login when no password hash exists", async () => {
  const email = uniqueEmail();
  const user = await prisma.user.create({
    data: { email, name: "OAuth Only" },
    select: { id: true },
  });
  createdUserIds.push(user.id);

  const result = await verifyUserCredentials(email, "CorrectHorse1");
  assert.equal(result, null);
});

test("keeps organization memberships after additional user registration", async () => {
  const ownerEmail = uniqueEmail();
  const owner = await createCredentialsUser({
    email: ownerEmail,
    password: "CorrectHorse1",
    name: "Owner",
  });
  assert.equal(owner.ok, true);
  if (!owner.ok) {
    return;
  }
  createdUserIds.push(owner.user.id);

  const organization = await prisma.organization.create({
    data: {
      name: "Task3 Org",
      slug: `task3-org-${randomUUID()}`,
    },
    select: { id: true, slug: true },
  });
  createdOrganizationIds.push(organization.id);

  await prisma.organizationMember.create({
    data: {
      userId: owner.user.id,
      organizationId: organization.id,
      role: "OWNER",
    },
  });

  const second = await createCredentialsUser({
    email: uniqueEmail(),
    password: "CorrectHorse1",
  });
  assert.equal(second.ok, true);
  if (second.ok) {
    createdUserIds.push(second.user.id);
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: {
        userId: owner.user.id,
        organizationId: organization.id,
      },
    },
  });
  assert.ok(membership);
  assert.equal(membership.role, "OWNER");
});
