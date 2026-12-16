import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assertDemoSeedAllowed } from "./seed-guards";

describe("demo seed safety", () => {
  it("blocks demo seed in production", () => {
    assert.throws(
      () => assertDemoSeedAllowed({ SEED_DEMO: "true", NODE_ENV: "production", ALLOW_DEMO_SEED: "true" }),
      /NODE_ENV=production/,
    );
  });
  it("requires explicit ALLOW_DEMO_SEED", () => {
    assert.throws(
      () => assertDemoSeedAllowed({ SEED_DEMO: "true", NODE_ENV: "development" }),
      /ALLOW_DEMO_SEED/,
    );
  });
  it("allows local demo seed when explicitly opted in", () => {
    assert.doesNotThrow(() =>
      assertDemoSeedAllowed({ SEED_DEMO: "true", NODE_ENV: "development", ALLOW_DEMO_SEED: "true" }),
    );
  });
});
