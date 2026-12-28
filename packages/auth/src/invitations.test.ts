import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { getPrisma } from "@memori-abadi/database";
import { sha256 } from "@memori-abadi/security";
import {
  INVITATION_TTL_MS,
  InvitationError,
  acceptOrganizationInvitation,
  buildInvitationUrl,
  createOrganizationInvitation,
  invitationStatus,
  previewInvitationByRawToken,
  regenerateOrganizationInvitation,
  revokeOrganizationInvitation,
} from "./invitations";
import { createCredentialsUser } from "./users";

const prisma = getPrisma();
const createdUserIds: string[] = [];
const createdOrganizationIds: string[] = [];
const BASE = "https://cloud.example.test";

function uniqueEmail(prefix = "invite"): string {
  return `${prefix}-${randomUUID()}@example.com`;
}

function uniqueSlug(): string {
  return `inv-${randomUUID().slice(0, 8)}`;
}

async function registerTrackedUser(name: string, email = uniqueEmail()) {
  const result = await createCredentialsUser({
    email,
    password: "CorrectHorse1",
    name,
  });
  assert.equal(result.ok, true);
  if (!result.ok) throw new Error("failed to provision user");
  createdUserIds.push(result.user.id);
  return result.user;
}

async function createTrackedOrganization(actorUserId: string) {
  const organization = await prisma.organization.create({
    data: { name: "Invite Org", slug: uniqueSlug() },
    select: { id: true, name: true, slug: true },
  });
  createdOrganizationIds.push(organization.id);
  await prisma.organizationMember.create({
    data: { userId: actorUserId, organizationId: organization.id, role: "OWNER" },
  });
  return organization;
}

after(async () => {
  if (createdOrganizationIds.length > 0) {
    await prisma.organizationInvitation.deleteMany({
      where: { organizationId: { in: createdOrganizationIds } },
    });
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

test("buildInvitationUrl uses trusted base and raw token query", () => {
  const url = buildInvitationUrl("raw-token-value", `${BASE}/ignored/path`);
  assert.equal(url, `${BASE}/invitations/accept?token=raw-token-value`);
});

test("create stores only SHA-256 token hash and rotates pending invite", async () => {
  const owner = await registerTrackedUser("Owner");
  const org = await createTrackedOrganization(owner.id);
  const email = uniqueEmail("crew");

  const first = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email,
    role: "OPERATOR",
    publicBaseUrl: BASE,
  });
  assert.match(first.invitationUrl, new RegExp(`^${BASE}/invitations/accept\\?token=`));
  assert.equal(first.invitation.tokenHash, sha256(first.rawToken));
  assert.equal(first.invitation.email, email.toLowerCase());
  assert.ok(first.invitation.expiresAt.getTime() - Date.now() <= INVITATION_TTL_MS + 5_000);

  const second = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email,
    role: "VIEWER",
    publicBaseUrl: BASE,
  });
  assert.notEqual(first.invitation.id, second.invitation.id);
  assert.notEqual(first.rawToken, second.rawToken);

  const old = await prisma.organizationInvitation.findUnique({ where: { id: first.invitation.id } });
  assert.ok(old?.revokedAt);

  await assert.rejects(
    () => previewInvitationByRawToken(first.rawToken),
    (err: unknown) => err instanceof InvitationError && err.code === "revoked",
  );
});

test("ADMIN cannot invite OWNER; OPERATOR cannot invite", async () => {
  const owner = await registerTrackedUser("Owner2");
  const org = await createTrackedOrganization(owner.id);
  const admin = await registerTrackedUser("Admin");
  await prisma.organizationMember.create({
    data: { userId: admin.id, organizationId: org.id, role: "ADMIN" },
  });
  const operator = await registerTrackedUser("Operator");
  await prisma.organizationMember.create({
    data: { userId: operator.id, organizationId: org.id, role: "OPERATOR" },
  });

  await assert.rejects(
    () =>
      createOrganizationInvitation({
        organizationId: org.id,
        actorUserId: admin.id,
        actorRole: "ADMIN",
        email: uniqueEmail(),
        role: "OWNER",
        publicBaseUrl: BASE,
      }),
    (err: unknown) => err instanceof InvitationError && err.code === "forbidden",
  );

  await assert.rejects(
    () =>
      createOrganizationInvitation({
        organizationId: org.id,
        actorUserId: operator.id,
        actorRole: "OPERATOR",
        email: uniqueEmail(),
        role: "VIEWER",
        publicBaseUrl: BASE,
      }),
    (err: unknown) => err instanceof InvitationError && err.code === "forbidden",
  );
});

test("cannot invite an existing member", async () => {
  const owner = await registerTrackedUser("Owner3");
  const org = await createTrackedOrganization(owner.id);
  const member = await registerTrackedUser("Member");
  await prisma.organizationMember.create({
    data: { userId: member.id, organizationId: org.id, role: "VIEWER" },
  });

  await assert.rejects(
    () =>
      createOrganizationInvitation({
        organizationId: org.id,
        actorUserId: owner.id,
        actorRole: "OWNER",
        email: member.email,
        role: "OPERATOR",
        publicBaseUrl: BASE,
      }),
    (err: unknown) => err instanceof InvitationError && err.code === "already_member",
  );
});

test("accept creates credentials user and membership; token cannot be reused", async () => {
  const owner = await registerTrackedUser("Owner4");
  const org = await createTrackedOrganization(owner.id);
  const inviteEmail = uniqueEmail("newhire");

  const created = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email: inviteEmail,
    role: "OPERATOR",
    publicBaseUrl: BASE,
  });

  const preview = await previewInvitationByRawToken(created.rawToken);
  assert.equal(preview.email, inviteEmail.toLowerCase());
  assert.equal(preview.status, "pending");
  assert.equal(preview.organizationSlug, org.slug);

  const accepted = await acceptOrganizationInvitation({
    rawToken: created.rawToken,
    password: "CorrectHorse1",
    name: "New Hire",
  });
  assert.equal(accepted.createdUser, true);
  assert.equal(accepted.organizationSlug, org.slug);
  createdUserIds.push(accepted.userId);

  const membership = await prisma.organizationMember.findUnique({
    where: {
      userId_organizationId: { userId: accepted.userId, organizationId: org.id },
    },
  });
  assert.ok(membership);
  assert.equal(membership.role, "OPERATOR");

  const user = await prisma.user.findUnique({ where: { id: accepted.userId } });
  assert.ok(user?.emailVerified);
  assert.equal(user?.email, inviteEmail.toLowerCase());

  await assert.rejects(
    () => acceptOrganizationInvitation({ rawToken: created.rawToken, password: "CorrectHorse1" }),
    (err: unknown) => err instanceof InvitationError && err.code === "accepted",
  );
});

test("existing account must sign in; session email must match", async () => {
  const owner = await registerTrackedUser("Owner5");
  const org = await createTrackedOrganization(owner.id);
  const existing = await registerTrackedUser("Existing");

  const created = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email: existing.email,
    role: "VIEWER",
    publicBaseUrl: BASE,
  });

  await assert.rejects(
    () => acceptOrganizationInvitation({ rawToken: created.rawToken, password: "CorrectHorse1" }),
    (err: unknown) => err instanceof InvitationError && err.code === "sign_in_required",
  );

  const other = await registerTrackedUser("Other");
  await assert.rejects(
    () =>
      acceptOrganizationInvitation({
        rawToken: created.rawToken,
        sessionUserId: other.id,
      }),
    (err: unknown) => err instanceof InvitationError && err.code === "email_mismatch",
  );

  const accepted = await acceptOrganizationInvitation({
    rawToken: created.rawToken,
    sessionUserId: existing.id,
  });
  assert.equal(accepted.createdUser, false);
  assert.equal(accepted.userId, existing.id);
});

test("revoke and regenerate invalidate prior tokens", async () => {
  const owner = await registerTrackedUser("Owner6");
  const org = await createTrackedOrganization(owner.id);
  const email = uniqueEmail("rotate");

  const first = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email,
    role: "ADMIN",
    publicBaseUrl: BASE,
  });

  await revokeOrganizationInvitation({
    organizationId: org.id,
    invitationId: first.invitation.id,
    actorRole: "OWNER",
  });
  await assert.rejects(
    () => previewInvitationByRawToken(first.rawToken),
    (err: unknown) => err instanceof InvitationError && err.code === "revoked",
  );

  const again = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email,
    role: "ADMIN",
    publicBaseUrl: BASE,
  });
  const regenerated = await regenerateOrganizationInvitation({
    organizationId: org.id,
    invitationId: again.invitation.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    publicBaseUrl: BASE,
  });
  assert.notEqual(again.rawToken, regenerated.rawToken);
  await assert.rejects(
    () => previewInvitationByRawToken(again.rawToken),
    (err: unknown) => err instanceof InvitationError && err.code === "revoked",
  );
  const preview = await previewInvitationByRawToken(regenerated.rawToken);
  assert.equal(preview.status, "pending");
});

test("expired invitation is rejected", async () => {
  const owner = await registerTrackedUser("Owner7");
  const org = await createTrackedOrganization(owner.id);
  const past = new Date(Date.now() - 60_000);
  const created = await createOrganizationInvitation({
    organizationId: org.id,
    actorUserId: owner.id,
    actorRole: "OWNER",
    email: uniqueEmail("expired"),
    role: "VIEWER",
    publicBaseUrl: BASE,
    now: past,
  });
  // Force expiry relative to "now" by using an early expiresAt via direct update.
  await prisma.organizationInvitation.update({
    where: { id: created.invitation.id },
    data: { expiresAt: past },
  });
  assert.equal(invitationStatus({ acceptedAt: null, revokedAt: null, expiresAt: past }), "expired");
  await assert.rejects(
    () => previewInvitationByRawToken(created.rawToken),
    (err: unknown) => err instanceof InvitationError && err.code === "expired",
  );
});

test("raw token is never equal to stored hash encoding shortcuts", () => {
  const raw = "a".repeat(43);
  assert.notEqual(raw, sha256(raw));
  assert.notEqual(raw, createHash("sha256").update(raw).digest("base64url"));
});
