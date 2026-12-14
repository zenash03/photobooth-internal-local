import { timingSafeEqual } from "node:crypto";
import { runSweep } from "@/lib/server/monitoring/sweep";

/**
 * Offline sweep for hosts without a long-running server. Call every minute with
 * `Authorization: Bearer $CRON_SECRET`. Disabled (404) when CRON_SECRET is not set.
 */
export async function POST(request: Request): Promise<Response> {
  const secret = process.env["CRON_SECRET"];
  if (!secret) return new Response("Not found", { status: 404 });
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return new Response("Unauthorized", { status: 401 });
  }
  const prune = new URL(request.url).searchParams.get("prune") === "1";
  return Response.json(await runSweep(new Date(), { prune }));
}
