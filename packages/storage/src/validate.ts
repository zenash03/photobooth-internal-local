import { ABSOLUTE_MAX_OBJECT_BYTES, ABSOLUTE_MAX_SIGNED_URL_TTL_SECONDS } from "./limits";
import { StorageValidationError } from "./errors";
import { assertObjectKey } from "./keys";
import type { StorageConfig } from "./types";

export function validateContentType(contentType: string, config: StorageConfig): string {
  const type = contentType.trim().toLowerCase();
  if (!type) throw new StorageValidationError("Content type is required");
  if (!(config.allowedContentTypes as readonly string[]).includes(type)) {
    throw new StorageValidationError("Unsupported content type");
  }
  return type;
}

export function validateContentLength(contentLength: number | undefined, config: StorageConfig): number | undefined {
  if (contentLength === undefined) return undefined;
  if (!Number.isInteger(contentLength) || contentLength <= 0) {
    throw new StorageValidationError("Content length must be a positive integer");
  }
  const max = Math.min(config.maxObjectBytes, ABSOLUTE_MAX_OBJECT_BYTES);
  if (contentLength > max) {
    throw new StorageValidationError(`Object exceeds maximum size of ${max} bytes`);
  }
  return contentLength;
}

export function validateSignedUrlTtl(seconds: number | undefined, fallback: number): number {
  const value = seconds ?? fallback;
  if (!Number.isInteger(value) || value <= 0) {
    throw new StorageValidationError("Signed URL TTL must be a positive integer (seconds)");
  }
  if (value > ABSOLUTE_MAX_SIGNED_URL_TTL_SECONDS) {
    throw new StorageValidationError(`Signed URL TTL must be ≤ ${ABSOLUTE_MAX_SIGNED_URL_TTL_SECONDS} seconds`);
  }
  return value;
}

export function validatePutInput(
  input: { key: string; contentType: string; contentLength?: number; metadata?: Record<string, string> },
  config: StorageConfig,
): { key: string; contentType: string; contentLength: number | undefined; metadata: Record<string, string> } {
  const key = assertObjectKey(input.key);
  const contentType = validateContentType(input.contentType, config);
  const contentLength = validateContentLength(input.contentLength, config);
  const metadata = sanitizeMetadata(input.metadata);
  return { key, contentType, contentLength, metadata };
}

function sanitizeMetadata(raw: Record<string, string> | undefined): Record<string, string> {
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = k.trim().toLowerCase();
    if (!/^[a-z0-9-]{1,64}$/.test(key)) {
      throw new StorageValidationError("Metadata key is invalid");
    }
    if (typeof v !== "string" || v.length > 1024) {
      throw new StorageValidationError("Metadata value is invalid");
    }
    if (/[\r\n]/.test(v)) {
      throw new StorageValidationError("Metadata value must be a single line");
    }
    out[key] = v;
  }
  if (Object.keys(out).length > 20) {
    throw new StorageValidationError("Too many metadata entries");
  }
  return out;
}
