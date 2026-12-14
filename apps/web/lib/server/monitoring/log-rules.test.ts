import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { groupDrafts, logNotification } from "./log-rules";

describe("logNotification", () => {
  it("print failures are critical, capture failures are warnings", () => {
    const p = logNotification("B", { level: "error", event: "print.failed", message: "Spooler error", code: "SPOOLER_ERROR" });
    assert.equal(p?.severity, "CRITICAL");
    assert.equal(p?.body, "Spooler error (SPOOLER_ERROR)");
    const c = logNotification("B", { level: "warn", event: "capture.failed", message: "Timed out" });
    assert.equal(c?.severity, "WARNING");
    assert.equal(c?.dedupeKey, "capture.failed");
  });

  it("successes and info logs raise nothing", () => {
    assert.equal(logNotification("B", { level: "info", event: "print.succeeded", message: "ok" }), null);
    assert.equal(logNotification("B", { level: "info", message: "Session started" }), null);
    assert.equal(logNotification("B", { level: "warn", message: "Slow render" }), null);
  });

  it("plain errors are keyed by code, or by message when there is no code", () => {
    const a = logNotification("B", { level: "error", code: "RENDER_FAILED", message: "x" });
    const b = logNotification("B", { level: "error", code: "RENDER_FAILED", message: "y" });
    assert.equal(a?.dedupeKey, b?.dedupeKey);
    const c = logNotification("B", { level: "error", message: "Something broke" });
    assert.equal(c?.dedupeKey, "error:Something broke");
  });

  it("fatal and crashes are critical", () => {
    assert.equal(logNotification("B", { level: "fatal", message: "OOM" })?.severity, "CRITICAL");
    assert.equal(logNotification("B", { level: "error", event: "app.crashed", message: "Renderer gone" })?.type, "app.crashed");
  });
});

describe("groupDrafts", () => {
  it("folds repeats in one batch", () => {
    const d = logNotification("B", { level: "error", event: "print.failed", message: "x" })!;
    const e = logNotification("B", { level: "warn", event: "capture.failed", message: "y" })!;
    const g = groupDrafts([d, e, d, d]);
    assert.deepEqual(g.map((x) => [x.dedupeKey, x.count]), [["print.failed", 3], ["capture.failed", 1]]);
  });
});
