import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  MemoryRateLimitStore,
  RATE_LIMIT_POLICIES,
  enforceRateLimit,
  setRateLimitStoreForTests,
} from "./index";

describe("enforceRateLimit", () => {
  afterEach(() => {
    setRateLimitStoreForTests(null);
    delete process.env["RATE_LIMIT_MODE"];
  });

  it("allows requests under the limit and blocks over it", async () => {
    process.env["RATE_LIMIT_MODE"] = "memory";
    const store = new MemoryRateLimitStore();
    setRateLimitStoreForTests(store);

    const limit = RATE_LIMIT_POLICIES.login.limit;
    for (let i = 0; i < limit; i++) {
      const ok = await enforceRateLimit({ bucket: "login", key: "ip:user", required: true });
      assert.equal(ok.ok, true);
    }
    const blocked = await enforceRateLimit({ bucket: "login", key: "ip:user", required: true });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.ok(blocked.retryAfterSec > 0);
  });

  it("isolates buckets and keys", async () => {
    process.env["RATE_LIMIT_MODE"] = "memory";
    setRateLimitStoreForTests(new MemoryRateLimitStore());

    for (let i = 0; i < RATE_LIMIT_POLICIES["device-activate"].limit; i++) {
      assert.equal((await enforceRateLimit({ bucket: "device-activate", key: "a", required: true })).ok, true);
    }
    assert.equal((await enforceRateLimit({ bucket: "device-activate", key: "a", required: true })).ok, false);
    assert.equal((await enforceRateLimit({ bucket: "device-activate", key: "b", required: true })).ok, true);
    assert.equal((await enforceRateLimit({ bucket: "device-payment", key: "a", required: true })).ok, true);
  });
});
