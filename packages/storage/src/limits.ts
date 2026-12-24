/** Guest photo defaults. Callers may pass tighter limits; never raise above these maxima. */

export const ALLOWED_PHOTO_CONTENT_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AllowedPhotoContentType = (typeof ALLOWED_PHOTO_CONTENT_TYPES)[number];

export const DEFAULT_MAX_OBJECT_BYTES = 25 * 1024 * 1024; // 25 MiB
export const ABSOLUTE_MAX_OBJECT_BYTES = 50 * 1024 * 1024; // hard ceiling

export const DEFAULT_UPLOAD_URL_TTL_SECONDS = 15 * 60;
export const DEFAULT_DOWNLOAD_URL_TTL_SECONDS = 60 * 60;
export const ABSOLUTE_MAX_SIGNED_URL_TTL_SECONDS = 7 * 24 * 60 * 60; // S3/R2 max

export const CONTENT_TYPE_EXTENSION: Record<AllowedPhotoContentType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isAllowedPhotoContentType(value: string): value is AllowedPhotoContentType {
  return (ALLOWED_PHOTO_CONTENT_TYPES as readonly string[]).includes(value);
}
