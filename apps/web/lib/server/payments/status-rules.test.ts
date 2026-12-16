import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mapMidtransStatus, nextStatus } from "./status-rules";

describe("mapMidtransStatus", () => {
  it("maps the main states", () => {
    assert.equal(mapMidtransStatus("settlement"), "PAID");
    assert.equal(mapMidtransStatus("capture", "accept"), "PAID");
    assert.equal(mapMidtransStatus("capture", "challenge"), "PENDING");
    assert.equal(mapMidtransStatus("pending"), "PENDING");
    assert.equal(mapMidtransStatus("expire"), "EXPIRED");
    assert.equal(mapMidtransStatus("cancel"), "CANCELLED");
    assert.equal(mapMidtransStatus("failure"), "FAILED");
    assert.equal(mapMidtransStatus("refund"), "REFUNDED");
    assert.equal(mapMidtransStatus("partial_refund"), "REFUNDED");
  });
  it("ignores deny and unknown states", () => {
    assert.equal(mapMidtransStatus("deny"), null);
    assert.equal(mapMidtransStatus(undefined), null);
    assert.equal(mapMidtransStatus("something-new"), null);
  });
});

describe("nextStatus", () => {
  it("moves forward only", () => {
    assert.equal(nextStatus("PENDING", "PAID"), "PAID");
    assert.equal(nextStatus("PAID", "PENDING"), "PAID", "a late pending never undoes paid");
    assert.equal(nextStatus("PAID", "EXPIRED"), "PAID");
    assert.equal(nextStatus("PAID", "REFUNDED"), "REFUNDED");
    assert.equal(nextStatus("PENDING", null), "PENDING");
  });
  it("lets a late settlement win over expired or cancelled", () => {
    assert.equal(nextStatus("EXPIRED", "PAID"), "PAID");
    assert.equal(nextStatus("CANCELLED", "PAID"), "PAID");
  });
});
