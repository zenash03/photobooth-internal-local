import assert from "node:assert/strict";
import { test } from "node:test";
import { safeAuthCallbackUrl } from "./auth-callback";

test("safeAuthCallbackUrl allows relative invitation paths", () => {
  assert.equal(
    safeAuthCallbackUrl("/invitations/accept?token=abc"),
    "/invitations/accept?token=abc",
  );
  assert.equal(safeAuthCallbackUrl("/dashboard"), "/dashboard");
});

test("safeAuthCallbackUrl rejects open redirects", () => {
  assert.equal(safeAuthCallbackUrl("https://evil.test"), "/dashboard");
  assert.equal(safeAuthCallbackUrl("//evil.test"), "/dashboard");
  assert.equal(safeAuthCallbackUrl("\\evil"), "/dashboard");
  assert.equal(safeAuthCallbackUrl(null), "/dashboard");
});
