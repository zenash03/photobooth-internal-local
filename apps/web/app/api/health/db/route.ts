import { checkDatabaseConnection } from "@memori-abadi/database";
import { connection } from "next/server";

/**
 * Liveness/readiness for the database. In production only `{ ok }` is returned so the endpoint
 * cannot be used for schema reconnaissance. Detailed table lists remain available when
 * NODE_ENV is not production (local/dev diagnostics).
 */
export async function GET() {
  await connection();

  try {
    const result = await checkDatabaseConnection();
    if (process.env["NODE_ENV"] === "production") {
      return Response.json({ ok: result.ok });
    }
    return Response.json({
      ok: result.ok,
      tables: result.tables,
      missingTables: result.missingTables,
    });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
