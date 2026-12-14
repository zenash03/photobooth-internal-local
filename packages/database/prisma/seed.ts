/**
 * Seeds the database. Safe to run again: existing rows are left alone.
 *
 * Always: the first admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 * With SEED_DEMO=true: dummy accounts to try the dashboard with:
 *   - a second admin       admin2@demo.test
 *   - owner on own Midtrans account   owner@demo.test   ("Demo Foto Studio")
 *   - owner on the central account    owner2@demo.test  ("Demo Event Booth")
 *   - two licenses for each owner (one lifetime, one expiring in 30 days)
 * All demo accounts use SEED_DEMO_PASSWORD (default "demo-password-123").
 * Never enable SEED_DEMO on a production database.
 *
 * Run with `pnpm db:seed` from the repo root.
 */
import "dotenv/config";
import { generateLicenseKey, hashLicenseKey, hashPassword, licenseKeyHint } from "@snap2snap/security";
import { getDb } from "../src/index";

const db = getDb();

async function ensureAdmin(email: string, name: string, password: string): Promise<void> {
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`  admin  ${email}  (already exists)`);
    return;
  }
  await db.user.create({ data: { email, name, role: "ADMIN", passwordHash: await hashPassword(password) } });
  console.log(`  admin  ${email}  created`);
}

type DemoOwner = {
  orgName: string;
  phone: string;
  paymentMode: "OWN" | "CENTRAL";
  ownerName: string;
  email: string;
  licenses: Array<{ label: string; expiresInDays: number | null }>;
};

const DEMO_OWNERS: DemoOwner[] = [
  {
    orgName: "Demo Foto Studio",
    phone: "0812-0000-0001",
    paymentMode: "OWN",
    ownerName: "Demo Owner",
    email: "owner@demo.test",
    licenses: [
      { label: "Demo Booth Mall A", expiresInDays: null },
      { label: "Demo Booth Mall B", expiresInDays: 30 },
    ],
  },
  {
    orgName: "Demo Event Booth",
    phone: "0812-0000-0002",
    paymentMode: "CENTRAL",
    ownerName: "Demo Owner Two",
    email: "owner2@demo.test",
    licenses: [
      { label: "Demo Wedding Booth", expiresInDays: null },
      { label: "Demo Pop-up Booth", expiresInDays: 30 },
    ],
  },
];

async function ensureDemoOwner(o: DemoOwner, password: string): Promise<boolean> {
  const existing = await db.user.findUnique({ where: { email: o.email } });
  if (existing) {
    console.log(`  owner  ${o.email}  (already exists; its license keys were printed when it was created)`);
    return false;
  }
  const keys: string[] = [];
  const org = await db.organization.create({
    data: {
      name: o.orgName,
      contactEmail: o.email,
      contactPhone: o.phone,
      paymentMode: o.paymentMode,
      users: { create: { email: o.email, name: o.ownerName, role: "OWNER", passwordHash: await hashPassword(password) } },
    },
  });
  for (const l of o.licenses) {
    const key = generateLicenseKey();
    keys.push(`${key}  ${l.label}${l.expiresInDays ? ` (expires in ${l.expiresInDays} days)` : " (lifetime)"}`);
    await db.license.create({
      data: {
        organizationId: org.id,
        label: l.label,
        keyHash: hashLicenseKey(key)!,
        keyHint: licenseKeyHint(key),
        type: l.expiresInDays ? "EXPIRING" : "LIFETIME",
        expiresAt: l.expiresInDays ? new Date(Date.now() + l.expiresInDays * 86400_000) : null,
      },
    });
  }
  console.log(`  owner  ${o.email}  created: ${o.orgName}, guests pay into ${o.paymentMode === "OWN" ? "the owner's own" : "the central"} Midtrans account`);
  for (const k of keys) console.log(`         license ${k}`);
  return true;
}

async function main() {
  const email = process.env["SEED_ADMIN_EMAIL"]?.trim().toLowerCase();
  const password = process.env["SEED_ADMIN_PASSWORD"];
  if (!email || !password) throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD");
  if (password.length < 10) throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters");

  console.log("Seeding:");
  await ensureAdmin(email, "Admin", password);

  if (process.env["SEED_DEMO"] === "true") {
    const demoPassword = process.env["SEED_DEMO_PASSWORD"] || "demo-password-123";
    if (demoPassword.length < 10) throw new Error("SEED_DEMO_PASSWORD must be at least 10 characters");
    await ensureAdmin("admin2@demo.test", "Demo Admin", demoPassword);
    let createdKeys = false;
    for (const o of DEMO_OWNERS) createdKeys = (await ensureDemoOwner(o, demoPassword)) || createdKeys;
    console.log(`Demo accounts sign in with the password from SEED_DEMO_PASSWORD${process.env["SEED_DEMO_PASSWORD"] ? "" : ` ("${demoPassword}")`}.`);
    if (createdKeys) console.log("Copy the license keys now: they are not shown again (the database keeps only their hashes).");
  }
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
