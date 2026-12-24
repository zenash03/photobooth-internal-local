import { runSweep, summarizeGuestRetentionCleanup } from "./sweep";

const SWEEP_EVERY_MS = 60_000;
const PRUNE_EVERY_MS = 60 * 60_000;

const g = globalThis as unknown as { __snap2snapScheduler?: NodeJS.Timeout };

/** In-process scheduler for self-hosted (Docker) deployments. Started from instrumentation.ts. */
export function startScheduler(): void {
  if (g.__snap2snapScheduler) return;
  let lastPrune = 0;
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const prune = Date.now() - lastPrune >= PRUNE_EVERY_MS;
      const result = await runSweep(new Date(), { prune });
      if (prune) lastPrune = Date.now();
      if (result.markedOffline > 0) {
        console.log(`[monitor] marked ${result.markedOffline} booth(s) offline`);
      }
      const retention = result.guestRetention;
      if (
        retention.expiredSessionsFound > 0 ||
        retention.objectDeleteFailures > 0 ||
        retention.uploadAuthsCleaned > 0
      ) {
        console.log("[guest-retention]", summarizeGuestRetentionCleanup(retention));
      }
    } catch (err) {
      console.error("[monitor] sweep failed", err);
    } finally {
      running = false;
    }
  };
  g.__snap2snapScheduler = setInterval(() => void tick(), SWEEP_EVERY_MS);
  g.__snap2snapScheduler.unref();
  console.log("[monitor] offline sweep scheduled every 60 s");
}
