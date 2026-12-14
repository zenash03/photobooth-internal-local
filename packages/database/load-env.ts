import { config } from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.dirname(fileURLToPath(import.meta.url));
const workspaceRoot = path.resolve(packageRoot, "../..");

const envFiles = [
  path.join(workspaceRoot, ".env.local"),
  path.join(packageRoot, ".env.local"),
  path.join(workspaceRoot, ".env"),
  path.join(packageRoot, ".env"),
];

for (const file of envFiles) {
  config({ path: file });
}

export function getPooledDatabaseUrl(): string | undefined {
  const value = process.env.DATABASE_URL;
  if (value && value.length > 0) {
    return value;
  }
  return undefined;
}

export function getDirectDatabaseUrl(): string | undefined {
  const direct = process.env.DIRECT_URL;
  if (direct && direct.length > 0) {
    return direct;
  }

  const pooled = getPooledDatabaseUrl();
  if (pooled?.includes("-pooler.")) {
    return pooled.replace("-pooler.", ".");
  }

  return pooled;
}
