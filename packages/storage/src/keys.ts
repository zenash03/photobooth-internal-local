import { randomBytes } from "node:crypto";
import { CONTENT_TYPE_EXTENSION, isAllowedPhotoContentType, type AllowedPhotoContentType } from "./limits";
import { StorageValidationError } from "./errors";

const MAX_KEY_LENGTH = 512;
const SEGMENT_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

/**
 * Normalize and validate an object key. Rejects traversal, absolute paths, empty segments,
 * and characters outside a conservative allow-list. Never logs the key.
 */
export function normalizeObjectKey(raw: string): string {
  if (typeof raw !== "string" || raw.length === 0) {
    throw new StorageValidationError("Object key is required");
  }
  if (raw.length > MAX_KEY_LENGTH) {
    throw new StorageValidationError("Object key is too long");
  }
  if (raw.includes("\0") || raw.includes("\\")) {
    throw new StorageValidationError("Object key contains invalid characters");
  }
  if (raw.startsWith("/") || raw.endsWith("/")) {
    throw new StorageValidationError("Object key must not start or end with /");
  }
  if (raw.includes("//")) {
    throw new StorageValidationError("Object key must not contain empty segments");
  }

  const segments = raw.split("/");
  for (const segment of segments) {
    if (!segment || segment === "." || segment === "..") {
      throw new StorageValidationError("Object key must not contain path traversal");
    }
    if (!SEGMENT_PATTERN.test(segment)) {
      throw new StorageValidationError("Object key segment has invalid characters");
    }
  }
  return segments.join("/");
}

export function assertObjectKey(raw: string): string {
  return normalizeObjectKey(raw);
}

export type ObjectKeyParts = {
  /** Logical namespace, e.g. "photos". */
  prefix: string;
  /** Stable path segments (org id, session id, …). Each is validated. */
  parts: string[];
  contentType: AllowedPhotoContentType;
  /** Optional override of the random leaf id (tests). */
  id?: string;
};

/**
 * Build an opaque guest-photo key: `{prefix}/{part…}/{random}.{ext}`.
 * Random leaf ids prevent predictable public paths.
 */
export function buildGuestPhotoObjectKey(input: ObjectKeyParts): string {
  if (!isAllowedPhotoContentType(input.contentType)) {
    throw new StorageValidationError("Unsupported content type for guest photos");
  }
  const id = input.id ?? randomBytes(16).toString("hex");
  if (!/^[a-f0-9]{32}$/.test(id)) {
    throw new StorageValidationError("Object id must be 32 lowercase hex characters");
  }
  const ext = CONTENT_TYPE_EXTENSION[input.contentType];
  const leaf = `${id}.${ext}`;
  return normalizeObjectKey([input.prefix, ...input.parts, leaf].join("/"));
}
