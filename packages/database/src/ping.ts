import { checkDatabaseConnection } from "./check-connection";
import { getPrisma } from "./client";

async function main(): Promise<void> {
  const result = await checkDatabaseConnection();

  if (!result.ok) {
    console.error("Database reachable, but required tables are missing.");
    process.exitCode = 1;
    return;
  }

  console.log("Database connection ok.");
  console.log(`tables=${result.tables.join(",")}`);
  console.log(`constraints=${result.constraints.length}`);
}

main()
  .catch(() => {
    console.error("Database connection test failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPrisma().$disconnect();
  });
