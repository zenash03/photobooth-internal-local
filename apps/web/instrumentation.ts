export async function register() {
  // Offline detection runs inside the Node.js server unless disabled (e.g. serverless hosting,
  // where an external cron calls POST /api/cron/sweep instead).
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build" &&
    process.env.INTERNAL_SCHEDULER !== "off"
  ) {
    const { startScheduler } = await import("./lib/server/monitoring/scheduler");
    startScheduler();
  }
}
