import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dateToWibLocal,
  liveEventFor,
  parseEventTimes,
  parseSchedule,
  scheduleStatus,
  scheduleToInput,
  wibDay,
  wibDayStart,
  wibLocalToDate,
} from "@memori-abadi/contracts";

const at = (iso: string) => new Date(iso);

describe("frame schedule", () => {
  it("reads dates as WIB days, both days included", () => {
    const r = parseSchedule({ from: "2026-12-01", until: "2026-12-31" });
    assert.ok(r.ok);
    assert.equal(r.availableFrom!.toISOString(), "2026-11-30T17:00:00.000Z");
    assert.equal(r.availableUntil!.toISOString(), "2026-12-31T17:00:00.000Z");
    assert.deepEqual(scheduleToInput(r), { from: "2026-12-01", until: "2026-12-31" });
  });

  it("knows upcoming, live and ended around midnight WIB", () => {
    const r = parseSchedule({ from: "2026-12-01", until: "2026-12-31" });
    assert.ok(r.ok);
    assert.equal(scheduleStatus(r, at("2026-11-30T16:59:59Z")), "upcoming");
    assert.equal(scheduleStatus(r, at("2026-11-30T17:00:00Z")), "live");
    assert.equal(scheduleStatus(r, at("2026-12-31T16:59:59Z")), "live");
    assert.equal(scheduleStatus(r, at("2026-12-31T17:00:00Z")), "ended");
  });

  it("allows open ends and no schedule", () => {
    const none = parseSchedule({ from: "", until: "" });
    assert.ok(none.ok);
    assert.equal(scheduleStatus(none, new Date()), "always");
    const onlyEnd = parseSchedule({ from: "", until: "2026-01-05" });
    assert.ok(onlyEnd.ok);
    assert.equal(scheduleStatus(onlyEnd, at("2025-06-01T00:00:00Z")), "live");
  });

  it("refuses bad dates and an end before the start", () => {
    assert.equal(parseSchedule({ from: "2026-02-30", until: "" }).ok, false);
    assert.equal(parseSchedule({ from: "2026-12-10", until: "2026-12-09" }).ok, false);
    assert.ok(parseSchedule({ from: "2026-12-10", until: "2026-12-10" }).ok, "a one-day schedule is fine");
  });

  it("converts WIB days and times both ways", () => {
    assert.equal(wibDayStart("2026-05-01")!.toISOString(), "2026-04-30T17:00:00.000Z");
    assert.equal(wibDay(at("2026-04-30T17:00:00Z")), "2026-05-01");
    assert.equal(wibLocalToDate("2026-05-01T18:30")!.toISOString(), "2026-05-01T11:30:00.000Z");
    assert.equal(dateToWibLocal(at("2026-05-01T11:30:00Z")), "2026-05-01T18:30");
  });
});

describe("events", () => {
  const ev = (id: string, s: string, e: string, photoboxIds: string[] = [], created = "2026-01-01T00:00:00Z") => ({
    id,
    startsAt: at(s),
    endsAt: at(e),
    photoboxIds,
    createdAt: at(created),
  });

  it("picks the live event for this photobox only", () => {
    const events = [ev("mall", "2026-12-20T00:00:00Z", "2026-12-28T00:00:00Z", ["box-a"])];
    assert.equal(liveEventFor(events, "box-a", at("2026-12-24T00:00:00Z"))?.id, "mall");
    assert.equal(liveEventFor(events, "box-b", at("2026-12-24T00:00:00Z")), null);
    assert.equal(liveEventFor(events, "box-a", at("2026-12-28T00:00:00Z")), null, "ended exactly at endsAt");
  });

  it("lets the event that started last win when they overlap", () => {
    const fair = ev("fair", "2026-12-01T00:00:00Z", "2026-12-31T00:00:00Z");
    const party = ev("party", "2026-12-24T10:00:00Z", "2026-12-24T16:00:00Z");
    assert.equal(liveEventFor([fair, party], "box", at("2026-12-24T12:00:00Z"))?.id, "party");
    assert.equal(liveEventFor([fair, party], "box", at("2026-12-24T17:00:00Z"))?.id, "fair");
  });

  it("checks event times", () => {
    assert.ok(parseEventTimes("2026-12-24T18:00", "2026-12-24T23:00").ok);
    assert.equal(parseEventTimes("2026-12-24T18:00", "2026-12-24T18:00").ok, false);
    assert.equal(parseEventTimes("", "2026-12-24T18:00").ok, false);
    assert.equal(parseEventTimes("2026-01-01T00:00", "2026-03-01T00:00").ok, false, "longer than 31 days");
  });
});
