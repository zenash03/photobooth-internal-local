import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

export * from "./generated/prisma/client";

const globalForPrisma = globalThis as unknown as { __snap2snapPrisma?: PrismaClient };

function createClient(): PrismaClient {
  const connectionString = process.env["DATABASE_URL"];
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

/** One client per process (reused across hot reloads in development). Created on first use. */
export function getDb(): PrismaClient {
  globalForPrisma.__snap2snapPrisma ??= createClient();
  return globalForPrisma.__snap2snapPrisma;
}
