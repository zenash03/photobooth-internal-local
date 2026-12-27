import { createHash } from "node:crypto";
import {
  createObjectStorage,
  describeStorageConfig,
  resolveStorageConfig,
  StorageConfigError,
  type ObjectStorage,
  type S3StorageDeps,
  type StorageConfig,
} from "@memori-abadi/storage";

let cached: { configKey: string; storage: ObjectStorage } | null = null;
let testOverride: ObjectStorage | null = null;

function configCacheKey(config: StorageConfig): string {
  // Fingerprint credentials without retaining the secret in the key string beyond a short hash.
  const secretFp = createHash("sha256").update(config.secretAccessKey).digest("hex").slice(0, 12);
  return [
    config.endpoint,
    config.region,
    config.bucket,
    config.forcePathStyle ? "1" : "0",
    String(config.maxObjectBytes),
    config.accessKeyId,
    secretFp,
  ].join("|");
}

/** Test seam: inject a mock ObjectStorage (or null to clear). */
export function setObjectStorageForTests(storage: ObjectStorage | null): void {
  testOverride = storage;
  cached = null;
}

/**
 * Resolve the private object store for this process.
 * Credentials never leave the server; callers must not log signed URLs.
 */
export function getObjectStorage(deps?: S3StorageDeps): ObjectStorage {
  if (testOverride) return testOverride;
  const config = resolveStorageConfig(process.env);
  const key = configCacheKey(config);
  if (cached && cached.configKey === key && !deps) return cached.storage;
  const storage = createObjectStorage(config, deps);
  if (!deps) cached = { configKey: key, storage };
  return storage;
}

export function tryGetObjectStorage():
  | { ok: true; storage: ObjectStorage }
  | { ok: false; reason: string } {
  if (testOverride) return { ok: true, storage: testOverride };
  try {
    return { ok: true, storage: getObjectStorage() };
  } catch (err) {
    if (err instanceof StorageConfigError) {
      return { ok: false, reason: err.message };
    }
    return { ok: false, reason: err instanceof Error ? err.message : "Storage unavailable" };
  }
}

export function storageDiagnostics(): Record<string, unknown> | { configured: false; reason: string } {
  try {
    const config = resolveStorageConfig(process.env);
    return { configured: true, ...describeStorageConfig(config) };
  } catch (err) {
    return {
      configured: false,
      reason: err instanceof Error ? err.message : "Storage unavailable",
    };
  }
}
