import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { getPooledDatabaseUrl } from "../load-env";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/** True when `connectionString` points at a Neon Postgres host. */
export function isNeonUrl(connectionString: string): boolean {
  try {
    return new URL(connectionString).hostname.endsWith(".neon.tech");
  } catch {
    return false;
  }
}

/**
 * Pick Neon's WebSocket driver only on serverless hosts. Long-running Node (Docker, `next start`, local
 * dev) should use `pg` over the pooled URL — TCP is stable there; WebSocket failures surface as opaque
 * `ErrorEvent` values in server logs.
 */
export function shouldUseNeonServerlessAdapter(connectionString: string): boolean {
  if (!isNeonUrl(connectionString)) return false;

  const mode = process.env.DATABASE_DRIVER?.trim().toLowerCase();
  if (mode === "pg" || mode === "node-pg") return false;
  if (mode === "neon" || mode === "serverless") return true;

  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function createPrismaClient(): PrismaClient {
  const connectionString = getPooledDatabaseUrl();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }

  const adapter = shouldUseNeonServerlessAdapter(connectionString)
    ? new PrismaNeon({ connectionString })
    : new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export function getPrisma(): PrismaClient {
  const existing = globalForPrisma.prisma;
  if (existing) {
    return existing;
  }

  const client = createPrismaClient();
  // Reused across hot reloads in dev and across requests in production.
  globalForPrisma.prisma = client;
  return client;
}
