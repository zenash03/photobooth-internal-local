import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { describeStorageConfig, resolveStorageConfig } from "./config";
import { StorageConfigError } from "./errors";

describe("resolveStorageConfig", () => {
  it("reads STORAGE_* and never puts secrets in describeStorageConfig", () => {
    const config = resolveStorageConfig({
      STORAGE_ENDPOINT: "https://abc123.r2.cloudflarestorage.com/",
      STORAGE_REGION: "auto",
      STORAGE_ACCESS_KEY_ID: "akid",
      STORAGE_SECRET_ACCESS_KEY: "super-secret-value",
      STORAGE_BUCKET: "memori-photos",
      STORAGE_FORCE_PATH_STYLE: "false",
      STORAGE_MAX_OBJECT_BYTES: "1048576",
    });
    assert.equal(config.endpoint, "https://abc123.r2.cloudflarestorage.com");
    assert.equal(config.region, "auto");
    assert.equal(config.bucket, "memori-photos");
    assert.equal(config.forcePathStyle, false);
    assert.equal(config.maxObjectBytes, 1_048_576);
    assert.equal(config.secretAccessKey, "super-secret-value");

    const described = JSON.stringify(describeStorageConfig(config));
    assert.equal(described.includes("super-secret-value"), false);
    assert.equal(described.includes("akid"), false);
    assert.equal(JSON.parse(described)["endpointHost"], "abc123.r2.cloudflarestorage.com");
  });

  it("falls back to MINIO_* for local development", () => {
    const config = resolveStorageConfig({
      MINIO_ENDPOINT: "http://localhost:9000",
      MINIO_ACCESS_KEY: "minioadmin",
      MINIO_SECRET_KEY: "minioadmin",
      MINIO_BUCKET: "memori-abadi",
    });
    assert.equal(config.endpoint, "http://localhost:9000");
    assert.equal(config.accessKeyId, "minioadmin");
    assert.equal(config.bucket, "memori-abadi");
    assert.equal(config.forcePathStyle, true);
    assert.equal(config.region, "auto");
  });

  it("rejects missing config and credential embedding in the endpoint", () => {
    assert.throws(() => resolveStorageConfig({}), StorageConfigError);
    assert.throws(
      () =>
        resolveStorageConfig({
          STORAGE_ENDPOINT: "https://user:pass@example.com",
          STORAGE_ACCESS_KEY_ID: "a",
          STORAGE_SECRET_ACCESS_KEY: "b",
          STORAGE_BUCKET: "bucket",
        }),
      StorageConfigError,
    );
  });
});
