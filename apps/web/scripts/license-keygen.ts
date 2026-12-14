/** Prints a new Ed25519 key pair for signing license leases. Put the private key in LICENSE_SIGNING_PRIVATE_KEY. */
import { generateSigningKeyPair } from "@snap2snap/security";

const { privateKeyPem, publicKeyPem } = generateSigningKeyPair();
console.log("# Add to apps/web/.env.local (keep secret):");
console.log(`LICENSE_SIGNING_PRIVATE_KEY="${privateKeyPem.trim().replace(/\n/g, "\\n")}"`);
console.log("\n# Public key (the desktop app can embed this to verify leases offline):");
console.log(publicKeyPem);
