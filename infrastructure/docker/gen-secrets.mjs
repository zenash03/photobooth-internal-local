// Fills AUTH_SECRET, LICENSE_SIGNING_PRIVATE_KEY and SECRETS_KEY in a Docker .env file, only where they are empty.
// Never overwrites an existing value (changing them breaks booth leases / stored Midtrans keys).
//   node infrastructure/docker/gen-secrets.mjs [path/to/.env]
// Without Node installed:
//   docker run --rm -v "$PWD/infrastructure/docker:/w" node:22-alpine node /w/gen-secrets.mjs /w/.env
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const file = process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), ".env");
let text;
try {
  text = readFileSync(file, "utf8");
} catch {
  console.error(`${file} not found. Copy .env.example to .env first.`);
  process.exit(1);
}

const values = {
  AUTH_SECRET: () => randomBytes(32).toString("base64url"),
  LICENSE_SIGNING_PRIVATE_KEY: () => {
    const { privateKey } = generateKeyPairSync("ed25519");
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString().trim();
    return `"${pem.replace(/\n/g, "\\n")}"`;
  },
  SECRETS_KEY: () => randomBytes(32).toString("base64"),
};

for (const [name, make] of Object.entries(values)) {
  const re = new RegExp(`^${name}=(.*)$`, "m");
  const m = text.match(re);
  if (m && m[1].trim() !== "" && m[1].trim() !== '""') {
    console.log(`${name}: already set, left unchanged`);
  } else if (m) {
    text = text.replace(re, `${name}=${make()}`);
    console.log(`${name}: generated`);
  } else {
    text += `\n${name}=${make()}\n`;
    console.log(`${name}: generated (appended)`);
  }
}
writeFileSync(file, text);
console.log(`Updated ${file}. Back it up somewhere safe.`);
