import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateHealth, formatDuration, shouldSample } from "./rules";

const ok = { state: "connected" as const, model: "Canon EOS 60D" };
const types = (xs: Array<{ type: string }>) => xs.map((x) => x.type);

describe("evaluateHealth", () => {
  it("raises nothing when everything stays healthy", () => {
    const h = { camera: ok, printer: { ...ok, mediaRemaining: 300 }, disk: { freeBytes: 50e9 } };
    assert.deepEqual(evaluateHealth("B", h, h), []);
  });

  it("raises a camera problem once, then a recovery", () => {
    const bad = { camera: { state: "disconnected" as const, model: "Canon" } };
    assert.deepEqual(types(evaluateHealth("B", { camera: ok }, bad)), ["camera.problem"]);
    assert.deepEqual(evaluateHealth("B", bad, bad), [], "no repeat while still disconnected");
    assert.deepEqual(types(evaluateHealth("B", bad, { camera: ok })), ["camera.recovered"]);
  });

  it("reports a problem on the first heartbeat too", () => {
    const r = evaluateHealth("Booth A", null, { printer: { state: "error", errorMessage: "Paper jam" } });
    assert.equal(r[0]?.type, "printer.problem");
    assert.equal(r[0]?.severity, "CRITICAL");
    assert.equal(r[0]?.body, "Paper jam");
  });

  it("re-raises when the problem changes from disconnected to error", () => {
    const r = evaluateHealth("B", { camera: { state: "disconnected" } }, { camera: { state: "error" } });
    assert.deepEqual(types(r), ["camera.problem"]);
  });

  it("ignores parts that were not reported", () => {
    assert.deepEqual(evaluateHealth("B", { camera: { state: "error" } }, {}), []);
  });

  it("warns once when paper crosses the low mark and again when it runs out", () => {
    const p = (n: number) => ({ printer: { ...ok, mediaRemaining: n } });
    assert.deepEqual(types(evaluateHealth("B", p(25), p(20))), ["printer.paper-low"]);
    assert.deepEqual(evaluateHealth("B", p(20), p(12)), []);
    assert.deepEqual(types(evaluateHealth("B", p(3), p(0))), ["printer.paper-out"]);
    assert.deepEqual(evaluateHealth("B", p(0), p(0)), []);
    assert.deepEqual(evaluateHealth("B", p(0), p(400)), []);
  });

  it("warns when disk drops under 5 GB", () => {
    const d = (gb: number) => ({ disk: { freeBytes: gb * 1024 ** 3 } });
    assert.deepEqual(types(evaluateHealth("B", d(6), d(4))), ["disk.low"]);
    assert.deepEqual(evaluateHealth("B", d(4), d(3)), []);
  });

  it("raises when the hardware agent disconnects, then recovers", () => {
    assert.deepEqual(types(evaluateHealth("B", { agentConnected: true }, { agentConnected: false })), ["agent.problem"]);
    assert.deepEqual(evaluateHealth("B", { agentConnected: false }, { agentConnected: false }), []);
    assert.deepEqual(types(evaluateHealth("B", { agentConnected: false }, { agentConnected: true })), ["agent.recovered"]);
    assert.deepEqual(evaluateHealth("B", { agentConnected: true }, { camera: ok }), [], "omitted agentConnected is not a change");
  });
});

describe("shouldSample", () => {
  const now = new Date("2026-12-14T10:00:00Z");
  const last = { recordedAt: new Date("2026-12-14T09:58:00Z"), cameraState: "connected", printerState: "connected" };
  it("samples the first heartbeat", () => assert.equal(shouldSample(null, {}, now), true));
  it("skips within 5 minutes when nothing changed", () =>
    assert.equal(shouldSample(last, { camera: ok, printer: ok }, now), false));
  it("samples on a state change", () =>
    assert.equal(shouldSample(last, { camera: { state: "error" } }, now), true));
  it("samples after 5 minutes", () =>
    assert.equal(shouldSample({ ...last, recordedAt: new Date("2026-12-14T09:54:00Z") }, {}, now), true));
});

describe("formatDuration", () => {
  it("formats", () => {
    assert.equal(formatDuration(4 * 60_000), "4 min");
    assert.equal(formatDuration(135 * 60_000), "2 h 15 min");
    assert.equal(formatDuration(5 * 86400_000), "5 days");
  });
});

describe("currentIssues", () => {
  it("lists hardware, paper and disk problems", async () => {
    const { currentIssues } = await import("./rules");
    assert.deepEqual(currentIssues(null), []);
    const issues = currentIssues({
      agentConnected: false,
      camera: { state: "error" },
      printer: { state: "connected", mediaRemaining: 5 },
      disk: { freeBytes: 1e9 },
    });
    assert.deepEqual(issues.map((i) => i.label), ["Hardware agent disconnected", "Camera error", "Paper low", "Disk low"]);
  });
});
