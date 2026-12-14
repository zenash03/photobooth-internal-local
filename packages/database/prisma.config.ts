import { defineConfig } from "prisma/config";
import { getDirectDatabaseUrl } from "./load-env";

const fallbackUrl = "postgresql://127.0.0.1:5432/placeholder";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: getDirectDatabaseUrl() ?? fallbackUrl,
  },
});
