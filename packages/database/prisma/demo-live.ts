/**
 * Keeps the seeded DEMO photoboxes "online" by touching their last check-in every 30 seconds,
 * as a real desktop app's heartbeat would. "Demo Booth Campus" is left alone so one booth stays offline.
 * Only touches photoboxes whose hardware id starts with "demo-". Stop with Ctrl+C.
 *
 * Run with `pnpm demo:live` from the repo root.
 */
import "../load-env";
import { getPrisma } from "../src/index";

const db = getPrisma();

async function tick(): Promise<void> {
  const { count } = await db.photobox.updateMany({
    where: { hardwareId: { startsWith: "demo-" }, name: { not: "Demo Booth Campus" }, licenseId: { not: null } },
    data: { lastSeenAt: new Date(), connectionState: "ONLINE" },
  });
  console.log(`${new Date().toLocaleTimeString()}  ${count} demo photoboxes checked in`);
}

await tick();
setInterval(() => void tick().catch((err) => console.error(err)), 30_000);
