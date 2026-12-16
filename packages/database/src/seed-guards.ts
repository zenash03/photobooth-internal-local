/** Hard stops for demo seeding against production-like environments. */
export function assertDemoSeedAllowed(env: NodeJS.ProcessEnv = process.env): void {
  if (env["SEED_DEMO"] !== "true") return;
  if (env["NODE_ENV"] === "production") {
    throw new Error("SEED_DEMO=true is blocked when NODE_ENV=production. Refusing to seed demo data.");
  }
  if (env["ALLOW_DEMO_SEED"] !== "true") {
    throw new Error(
      "SEED_DEMO=true requires ALLOW_DEMO_SEED=true. Never enable this against a production database.",
    );
  }
}
