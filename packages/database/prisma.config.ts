import { defineConfig } from "prisma/config";
import { getDirectDatabaseUrl } from "./load-env";

// Only lets `prisma generate` run without a database; migrate and seed need a real DATABASE_URL.
const fallbackUrl = "postgresql://127.0.0.1:5432/placeholder";
const url = getDirectDatabaseUrl();
if (!url) {
  console.warn(
    "\n⚠ DATABASE_URL is not set: put it in .env.local at the repository root (see .env.example).\n" +
      "  Using a placeholder, which is fine for `prisma generate` but not for migrate or seed.\n",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: url ?? fallbackUrl,
  },
});
