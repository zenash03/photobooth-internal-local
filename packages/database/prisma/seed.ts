/**
 * Creates the first admin account (idempotent). Reads SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
 * Run with `pnpm db:seed` from the repo root.
 */
import "dotenv/config";
import { hashPassword } from "@snap2snap/security";
import { getDb } from "../src/index";

async function main() {
  const email = process.env["SEED_ADMIN_EMAIL"]?.trim().toLowerCase();
  const password = process.env["SEED_ADMIN_PASSWORD"];
  if (!email || !password) {
    throw new Error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD");
  }
  if (password.length < 10) {
    throw new Error("SEED_ADMIN_PASSWORD must be at least 10 characters");
  }
  const db = getDb();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email} already exists; nothing to do.`);
    return;
  }
  await db.user.create({
    data: { email, name: "Admin", role: "ADMIN", passwordHash: await hashPassword(password) },
  });
  console.log(`Created admin ${email}.`);
}

main()
  .then(() => process.exit(0))
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
