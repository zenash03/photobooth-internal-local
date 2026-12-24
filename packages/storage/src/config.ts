import {
  ABSOLUTE_MAX_OBJECT_BYTES,
  ALLOWED_PHOTO_CONTENT_TYPES,
  DEFAULT_MAX_OBJECT_BYTES,
  type AllowedPhotoContentType,
} from "./limits";
import { StorageConfigError } from "./errors";
import type { StorageConfig } from "./types";

function trim(value: string | undefined): string | undefined {
  const v = value?.trim();
  return v ? v : undefined;
}

function firstEnv(env: NodeJS.ProcessEnv, keys: string[]): string | undefined {
  for (const key of keys) {
    const v = trim(env[key]);
    if (v) return v;
  }
  return undefined;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "1" || v === "true" || v === "yes") return true;
  if (v === "0" || v === "false" || v === "no") return false;
  throw new StorageConfigError(`Invalid boolean for storage path style: ${raw}`);
}

function parseMaxBytes(raw: string | undefined): number {
  if (!raw) return DEFAULT_MAX_OBJECT_BYTES;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new StorageConfigError("STORAGE_MAX_OBJECT_BYTES must be a positive integer");
  }
  if (n > ABSOLUTE_MAX_OBJECT_BYTES) {
    throw new StorageConfigError(`STORAGE_MAX_OBJECT_BYTES must be ≤ ${ABSOLUTE_MAX_OBJECT_BYTES}`);
  }
  return n;
}

function assertHttpUrl(endpoint: string): string {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    throw new StorageConfigError("Storage endpoint must be a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new StorageConfigError("Storage endpoint must use http or https");
  }
  if (url.username || url.password) {
    throw new StorageConfigError("Storage endpoint must not embed credentials");
  }
  // Strip trailing slash; S3 SDK appends paths itself.
  return endpoint.replace(/\/+$/, "");
}

function assertBucket(name: string): string {
  // S3/MinIO bucket naming: 3–63 chars, lowercase letters, digits, dots, hyphens.
  if (name.length < 3 || name.length > 63 || name.includes("..") || name.includes(".-") || name.includes("-.")) {
    throw new StorageConfigError("Storage bucket name is invalid");
  }
  if (!/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(name)) {
    throw new StorageConfigError("Storage bucket name is invalid");
  }
  return name;
}

/**
 * Resolve private object-storage config from the environment.
 *
 * Prefer `STORAGE_*`. For local MinIO, `MINIO_*` is accepted as a fallback
 * (existing .env.example names). Credentials never leave the server process.
 */
export function resolveStorageConfig(env: NodeJS.ProcessEnv = process.env): StorageConfig {
  const endpoint = firstEnv(env, ["STORAGE_ENDPOINT", "MINIO_ENDPOINT"]);
  const accessKeyId = firstEnv(env, ["STORAGE_ACCESS_KEY_ID", "MINIO_ACCESS_KEY"]);
  const secretAccessKey = firstEnv(env, ["STORAGE_SECRET_ACCESS_KEY", "MINIO_SECRET_KEY"]);
  const bucket = firstEnv(env, ["STORAGE_BUCKET", "MINIO_BUCKET"]);
  const region = firstEnv(env, ["STORAGE_REGION"]) ?? "auto";

  if (!endpoint) throw new StorageConfigError("STORAGE_ENDPOINT (or MINIO_ENDPOINT) is not set");
  if (!accessKeyId) throw new StorageConfigError("STORAGE_ACCESS_KEY_ID (or MINIO_ACCESS_KEY) is not set");
  if (!secretAccessKey) throw new StorageConfigError("STORAGE_SECRET_ACCESS_KEY (or MINIO_SECRET_KEY) is not set");
  if (!bucket) throw new StorageConfigError("STORAGE_BUCKET (or MINIO_BUCKET) is not set");

  const forcePathStyle = parseBool(
    firstEnv(env, ["STORAGE_FORCE_PATH_STYLE"]),
    // MinIO and most self-hosted S3 need path-style. R2 usually works either way; default true is safer for local.
    true,
  );

  return {
    endpoint: assertHttpUrl(endpoint),
    region,
    accessKeyId,
    secretAccessKey,
    bucket: assertBucket(bucket),
    forcePathStyle,
    maxObjectBytes: parseMaxBytes(firstEnv(env, ["STORAGE_MAX_OBJECT_BYTES"])),
    allowedContentTypes: ALLOWED_PHOTO_CONTENT_TYPES as readonly AllowedPhotoContentType[],
  };
}

/** Safe facts for logs/diagnostics. Never includes secrets or signed URLs. */
export function describeStorageConfig(config: StorageConfig): Record<string, unknown> {
  return {
    endpointHost: (() => {
      try {
        return new URL(config.endpoint).host;
      } catch {
        return null;
      }
    })(),
    region: config.region,
    bucket: config.bucket,
    forcePathStyle: config.forcePathStyle,
    maxObjectBytes: config.maxObjectBytes,
    allowedContentTypes: [...config.allowedContentTypes],
  };
}
