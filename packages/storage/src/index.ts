export {
  StorageConfigError,
  StorageNotFoundError,
  StorageOperationError,
  StorageValidationError,
} from "./errors";
export {
  ALLOWED_PHOTO_CONTENT_TYPES,
  ABSOLUTE_MAX_OBJECT_BYTES,
  ABSOLUTE_MAX_SIGNED_URL_TTL_SECONDS,
  CONTENT_TYPE_EXTENSION,
  DEFAULT_DOWNLOAD_URL_TTL_SECONDS,
  DEFAULT_MAX_OBJECT_BYTES,
  DEFAULT_UPLOAD_URL_TTL_SECONDS,
  isAllowedPhotoContentType,
} from "./limits";
export type { AllowedPhotoContentType } from "./limits";
export { assertObjectKey, buildGuestPhotoObjectKey, normalizeObjectKey } from "./keys";
export type { ObjectKeyParts } from "./keys";
export { describeStorageConfig, resolveStorageConfig } from "./config";
export { createObjectStorage, S3ObjectStorage } from "./s3-storage";
export type { S3StorageDeps } from "./s3-storage";
export type {
  CreateDownloadUrlInput,
  CreateUploadUrlInput,
  GetObjectResult,
  ObjectStorage,
  PutObjectInput,
  PutObjectResult,
  SignedUrlResult,
  StorageConfig,
  StorageObjectMetadata,
} from "./types";
