/**
 * Prints new server secrets:
 * - an Ed25519 key pair for signing license leases (LICENSE_SIGNING_PRIVATE_KEY);
 * - a 32-byte key that encrypts owners' Midtrans server keys at rest (SECRETS_KEY).
 * Pass --secrets-only to print only SECRETS_KEY.
 */
import { randomBytes } from "node:crypto";
import { generateSigningKeyPair } from "@memori-abadi/security";

const secretsOnly = process.argv.includes("--secrets-only");
console.log("# Add to .env.local in the repository root (keep secret, back them up: losing SECRETS_KEY means owners must re-enter their Midtrans keys):");
if (!secretsOnly) {
  const { privateKeyPem, publicKeyPem } = generateSigningKeyPair();
  console.log(`LICENSE_SIGNING_PRIVATE_KEY="${privateKeyPem.trim().replace(/\n/g, "\\n")}"`);
  console.log(`SECRETS_KEY=${randomBytes(32).toString("base64")}`);
  console.log("\n# Public key (the desktop app can embed this to verify leases offline):");
  console.log(publicKeyPem);
} else {
  console.log(`SECRETS_KEY=${randomBytes(32).toString("base64")}`);
}
