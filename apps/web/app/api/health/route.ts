import { getDb } from "@snap2snap/database";

/** Liveness + database check, for Docker / load balancer health checks. */
export async function GET(): Promise<Response> {
  try {
    await getDb().$queryRaw`SELECT 1`;
    return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "database unreachable" }, { status: 503, headers: { "cache-control": "no-store" } });
  }
}
