import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { StorageValidationError } from "./errors";
import { assertObjectKey, buildGuestPhotoObjectKey, normalizeObjectKey } from "./keys";

describe("normalizeObjectKey / assertObjectKey", () => {
  it("accepts safe nested keys", () => {
    assert.equal(normalizeObjectKey("photos/org-1/sess-2/abc.def"), "photos/org-1/sess-2/abc.def");
    assert.equal(assertObjectKey("a/b_c-1.jpg"), "a/b_c-1.jpg");
  });

  it("rejects traversal, empty segments, and unsafe characters", () => {
    assert.throws(() => normalizeObjectKey("../secret"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("photos/../x"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("/absolute"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("trailing/"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("a//b"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("photos/has space/x"), StorageValidationError);
    assert.throws(() => normalizeObjectKey("photos\\win"), StorageValidationError);
    assert.throws(() => normalizeObjectKey(""), StorageValidationError);
  });
});

describe("buildGuestPhotoObjectKey", () => {
  it("builds an opaque random leaf with the right extension", () => {
    const key = buildGuestPhotoObjectKey({
      prefix: "photos",
      parts: ["orguuid", "sessuuid"],
      contentType: "image/jpeg",
      id: "a".repeat(32),
    });
    assert.equal(key, `photos/orguuid/sessuuid/${"a".repeat(32)}.jpg`);
  });

  it("rejects unsupported types and bad ids", () => {
    assert.throws(
      () =>
        buildGuestPhotoObjectKey({
          prefix: "photos",
          parts: ["org"],
          contentType: "image/jpeg",
          id: "short",
        }),
      StorageValidationError,
    );
    assert.throws(
      () =>
        buildGuestPhotoObjectKey({
          prefix: "photos",
          parts: [".."],
          contentType: "image/png",
        }),
      StorageValidationError,
    );
  });
});
