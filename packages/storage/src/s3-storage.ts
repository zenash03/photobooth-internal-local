import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Readable } from "node:stream";
import {
  DEFAULT_DOWNLOAD_URL_TTL_SECONDS,
  DEFAULT_UPLOAD_URL_TTL_SECONDS,
} from "./limits";
import { StorageNotFoundError, StorageOperationError } from "./errors";
import { assertObjectKey } from "./keys";
import type {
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
import { validatePutInput, validateSignedUrlTtl } from "./validate";

export type S3StorageDeps = {
  client: Pick<S3Client, "send">;
  getSignedUrl?: typeof getSignedUrl;
};

function createS3Client(config: StorageConfig): S3Client {
  const clientConfig: S3ClientConfig = {
    region: config.region,
    endpoint: config.endpoint,
    forcePathStyle: config.forcePathStyle,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    // Presigned browser/device uploads cannot reproduce SDK default CRC32 headers.
    requestChecksumCalculation: "WHEN_REQUIRED",
  };
  return new S3Client(clientConfig);
}

function isNotFound(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; $metadata?: { httpStatusCode?: number }; Code?: string };
  const status = e.$metadata?.httpStatusCode;
  if (status === 404) return true;
  const name = e.name ?? e.Code;
  return name === "NotFound" || name === "NoSuchKey" || name === "NotFoundError";
}

function wrapError(operation: string, err: unknown): never {
  if (err instanceof StorageNotFoundError || err instanceof StorageOperationError) throw err;
  if (isNotFound(err)) throw new StorageNotFoundError();
  const message = err instanceof Error ? err.message : "unknown error";
  // Never include request URLs or credentials from the underlying SDK error text beyond the message.
  throw new StorageOperationError(`Storage ${operation} failed: ${message}`, err);
}

function metadataFromHeaders(raw: Record<string, string> | undefined): Record<string, string> {
  if (!raw) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

/**
 * S3-compatible private object storage (MinIO, Cloudflare R2, AWS S3).
 * Bucket is fixed by config. Callers never select a bucket.
 */
export class S3ObjectStorage implements ObjectStorage {
  readonly bucket: string;
  private readonly config: StorageConfig;
  private readonly client: Pick<S3Client, "send">;
  private readonly signUrl: typeof getSignedUrl;

  constructor(config: StorageConfig, deps?: S3StorageDeps) {
    this.config = config;
    this.bucket = config.bucket;
    this.client = deps?.client ?? createS3Client(config);
    this.signUrl = deps?.getSignedUrl ?? getSignedUrl;
  }

  async putObject(input: PutObjectInput): Promise<PutObjectResult> {
    const validated = validatePutInput(input, this.config);
    try {
      const out = await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: validated.key,
          Body: input.body,
          ContentType: validated.contentType,
          ...(validated.contentLength !== undefined ? { ContentLength: validated.contentLength } : {}),
          ...(Object.keys(validated.metadata).length ? { Metadata: validated.metadata } : {}),
        }),
      );
      return { key: validated.key, etag: out.ETag ?? null };
    } catch (err) {
      wrapError("putObject", err);
    }
  }

  async getObject(key: string): Promise<GetObjectResult> {
    const objectKey = assertObjectKey(key);
    try {
      const out = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      if (!out.Body) throw new StorageOperationError("Storage getObject returned an empty body");
      // Node AWS SDK returns a stream body; keep it as Readable without buffering into memory.
      const body = out.Body as Readable;
      return {
        key: objectKey,
        body,
        contentType: out.ContentType ?? null,
        contentLength: out.ContentLength ?? null,
        etag: out.ETag ?? null,
        lastModified: out.LastModified ?? null,
        metadata: metadataFromHeaders(out.Metadata),
      };
    } catch (err) {
      wrapError("getObject", err);
    }
  }

  async deleteObject(key: string): Promise<void> {
    const objectKey = assertObjectKey(key);
    try {
      await this.client.send(
        new DeleteObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
    } catch (err) {
      wrapError("deleteObject", err);
    }
  }

  async headObject(key: string): Promise<StorageObjectMetadata> {
    const objectKey = assertObjectKey(key);
    try {
      const out = await this.client.send(
        new HeadObjectCommand({
          Bucket: this.bucket,
          Key: objectKey,
        }),
      );
      return {
        key: objectKey,
        contentType: out.ContentType ?? null,
        contentLength: out.ContentLength ?? null,
        etag: out.ETag ?? null,
        lastModified: out.LastModified ?? null,
        metadata: metadataFromHeaders(out.Metadata),
      };
    } catch (err) {
      wrapError("headObject", err);
    }
  }

  async objectExists(key: string): Promise<boolean> {
    try {
      await this.headObject(key);
      return true;
    } catch (err) {
      if (err instanceof StorageNotFoundError) return false;
      throw err;
    }
  }

  async createUploadUrl(input: CreateUploadUrlInput): Promise<SignedUrlResult> {
    const validated = validatePutInput(
      {
        key: input.key,
        contentType: input.contentType,
        contentLength: input.contentLength,
        ...(input.metadata ? { metadata: input.metadata } : {}),
      },
      this.config,
    );
    if (validated.contentLength === undefined) {
      throw new StorageOperationError("createUploadUrl requires contentLength");
    }
    const expiresIn = validateSignedUrlTtl(input.expiresInSeconds, DEFAULT_UPLOAD_URL_TTL_SECONDS);
    try {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: validated.key,
        ContentType: validated.contentType,
        ...(Object.keys(validated.metadata).length ? { Metadata: validated.metadata } : {}),
      });
      const url = await this.signUrl(this.client as S3Client, command, {
        expiresIn,
        signableHeaders: new Set(["content-type"]),
      });
      return {
        url,
        key: validated.key,
        expiresAt: new Date(Date.now() + expiresIn * 1000),
        requiredHeaders: { "content-type": validated.contentType },
      };
    } catch (err) {
      wrapError("createUploadUrl", err);
    }
  }

  async createDownloadUrl(input: CreateDownloadUrlInput): Promise<SignedUrlResult> {
    const objectKey = assertObjectKey(input.key);
    const expiresIn = validateSignedUrlTtl(input.expiresInSeconds, DEFAULT_DOWNLOAD_URL_TTL_SECONDS);
    try {
      const command = new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ...(input.responseContentType ? { ResponseContentType: input.responseContentType } : {}),
        ...(input.responseContentDisposition
          ? { ResponseContentDisposition: input.responseContentDisposition }
          : {}),
      });
      const url = await this.signUrl(this.client as S3Client, command, { expiresIn });
      return {
        url,
        key: objectKey,
        expiresAt: new Date(Date.now() + expiresIn * 1000),
        requiredHeaders: {},
      };
    } catch (err) {
      wrapError("createDownloadUrl", err);
    }
  }
}

export function createObjectStorage(config: StorageConfig, deps?: S3StorageDeps): ObjectStorage {
  return new S3ObjectStorage(config, deps);
}
