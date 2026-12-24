import type { Readable } from "node:stream";
import type { AllowedPhotoContentType } from "./limits";

export type StorageObjectMetadata = {
  key: string;
  contentType: string | null;
  contentLength: number | null;
  etag: string | null;
  lastModified: Date | null;
  /** User metadata stored with the object (string values only). */
  metadata: Record<string, string>;
};

export type PutObjectInput = {
  key: string;
  body: Uint8Array | Buffer | Readable;
  contentType: string;
  contentLength?: number;
  metadata?: Record<string, string>;
};

export type PutObjectResult = {
  key: string;
  etag: string | null;
};

export type GetObjectResult = {
  key: string;
  body: Readable;
  contentType: string | null;
  contentLength: number | null;
  etag: string | null;
  lastModified: Date | null;
  metadata: Record<string, string>;
};

export type SignedUrlResult = {
  /** Temporary URL. Never log. */
  url: string;
  key: string;
  expiresAt: Date;
  /** Headers the client must send exactly (e.g. Content-Type on upload). */
  requiredHeaders: Record<string, string>;
};

export type CreateUploadUrlInput = {
  key: string;
  contentType: string;
  /** Declared size; enforced as a validation bound (presign does not always enforce length). */
  contentLength: number;
  expiresInSeconds?: number;
  metadata?: Record<string, string>;
};

export type CreateDownloadUrlInput = {
  key: string;
  expiresInSeconds?: number;
  /** Optional override applied by S3 as response Content-Type. */
  responseContentType?: string;
  /** Optional override applied by S3 as Content-Disposition (e.g. attachment). */
  responseContentDisposition?: string;
};

/**
 * Private object store. Bucket is fixed by server config — never chosen by callers.
 * Implementations must not expose credentials or log signed URLs / secrets.
 */
export interface ObjectStorage {
  readonly bucket: string;
  putObject(input: PutObjectInput): Promise<PutObjectResult>;
  getObject(key: string): Promise<GetObjectResult>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<StorageObjectMetadata>;
  objectExists(key: string): Promise<boolean>;
  createUploadUrl(input: CreateUploadUrlInput): Promise<SignedUrlResult>;
  createDownloadUrl(input: CreateDownloadUrlInput): Promise<SignedUrlResult>;
}

export type StorageConfig = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  /** Path-style URLs (required for MinIO and most self-hosted S3). Default true. */
  forcePathStyle: boolean;
  maxObjectBytes: number;
  allowedContentTypes: readonly AllowedPhotoContentType[];
};
