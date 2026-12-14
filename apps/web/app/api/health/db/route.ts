import { checkDatabaseConnection } from "@snap2snap/database";
import { connection } from "next/server";

export async function GET() {
  await connection();

  try {
    const result = await checkDatabaseConnection();
    return Response.json({
      ok: result.ok,
      tables: result.tables,
      missingTables: result.missingTables,
    });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
