import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUCKET_MS, availability } from "./availability";

const now = new Date("2026-12-14T10:00:00Z");
const at = (minAgo: number, camera = "connected") => ({
  recordedAt: new Date(now.getTime() - minAgo * 60_000),
  cameraState: camera,
  printerState: "connected",
});

describe("availability", () => {
  it("has 96 buckets ending at now", () => {
    const r = availability({ now, activatedAt: new Date(0), onlineNow: true, samples: [] });
    assert.equal(r.buckets.length, 96);
    assert.equal(r.buckets.at(-1)?.end, now.toISOString());
  });

  it("marks buckets before activation inactive and leaves them out of uptime", () => {
    const activatedAt = new Date(now.getTime() - 60 * 60_000); // 1 h ago -> 4 buckets
    const samples = [at(55), at(40), at(25), at(10)];
    const r = availability({ now, activatedAt, onlineNow: true, samples });
    assert.equal(r.buckets.filter((b) => b.state !== "inactive").length, 4);
    assert.equal(r.uptimePercent, 100);
  });

  it("counts gaps as offline and hardware problems as degraded but up", () => {
    const activatedAt = new Date(now.getTime() - 60 * 60_000);
    const samples = [at(55), at(25, "error")]; // bucket 2 (45-30 min ago) empty, last bucket empty but online now
    const r = availability({ now, activatedAt, onlineNow: true, samples });
    const states = r.buckets.slice(-4).map((b) => b.state);
    assert.deepEqual(states, ["online", "offline", "degraded", "online"]);
    assert.equal(r.uptimePercent, 75);
  });

  it("returns null uptime when the booth was not active in the window", () => {
    const r = availability({ now, activatedAt: new Date(now.getTime() + BUCKET_MS), onlineNow: false, samples: [] });
    assert.equal(r.uptimePercent, null);
  });
});
