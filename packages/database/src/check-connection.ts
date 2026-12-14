import { getPrisma } from "./client";

const requiredTables = ["Organization", "OrganizationMember", "User"] as const;

export async function checkDatabaseConnection(): Promise<{
  ok: boolean;
  tables: string[];
  missingTables: string[];
  constraints: string[];
}> {
  const prisma = getPrisma();

  await prisma.$queryRaw`SELECT 1`;

  const tableRows = await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name::text AS table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_type = 'BASE TABLE'
    ORDER BY table_name
  `;

  const tables = tableRows.map((row) => row.table_name);
  const missingTables = requiredTables.filter(
    (table) => !tables.includes(table),
  );

  const constraintRows = await prisma.$queryRaw<
    Array<{ constraint_name: string; table_name: string; constraint_type: string }>
  >`
    SELECT
      constraint_name::text AS constraint_name,
      table_name::text AS table_name,
      constraint_type::text AS constraint_type
    FROM information_schema.table_constraints
    WHERE table_schema = 'public'
      AND table_name IN ('User', 'Organization', 'OrganizationMember')
    ORDER BY table_name, constraint_type, constraint_name
  `;

  return {
    ok: missingTables.length === 0,
    tables,
    missingTables: [...missingTables],
    constraints: constraintRows.map(
      (row) =>
        `${row.table_name}.${row.constraint_name}:${row.constraint_type}`,
    ),
  };
}
