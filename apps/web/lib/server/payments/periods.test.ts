import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { resolvePeriod, wibDay } from "./periods";

describe("payment periods (WIB)", () => {
  // 2026-03-01 01:30 WIB = 2026-02-28 18:30 UTC
  const now = new Date("2026-02-28T18:30:00Z");

  it("uses the WIB calendar day", () => {
    assert.equal(wibDay(now), "2026-03-01");
    assert.equal(wibDay(new Date("2026-02-28T16:59:59Z")), "2026-02-28");
  });

  it("today starts at WIB midnight", () => {
    const p = resolvePeriod("today", now);
    assert.equal(p.from.toISOString(), "2026-02-28T17:00:00.000Z");
    assert.equal(p.to.toISOString(), "2026-03-01T17:00:00.000Z");
    assert.deepEqual(p.days, ["2026-03-01"]);
  });

  it("last month across a year boundary", () => {
    const p = resolvePeriod("lastmonth", new Date("2026-01-10T05:00:00Z"));
    assert.equal(p.days[0], "2025-12-01");
    assert.equal(p.days.at(-1), "2025-12-31");
    assert.equal(p.days.length, 31);
  });

  it("this month on the 1st holds one day, 30d holds 30, unknown falls back to 30d", () => {
    assert.equal(resolvePeriod("month", now).days.length, 1);
    assert.equal(resolvePeriod("30d", now).days.length, 30);
    assert.equal(resolvePeriod("bogus", now).value, "30d");
  });
});
