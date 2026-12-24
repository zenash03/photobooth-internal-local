import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { describe, it } from "node:test";
import { PutObjectCommand, GetObjectCommand, HeadObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { StorageNotFoundError, StorageValidationError } from "./errors";
import { S3ObjectStorage } from "./s3-storage";
import type { StorageConfig } from "./types";

const config: StorageConfig = {
  endpoint: "http://localhost:9000",
  region: "auto",
  accessKeyId: "test",
  secretAccessKey: "test-secret",
  bucket: "memori-abadi",
  forcePathStyle: true,
  maxObjectBytes: 1024,
  allowedContentTypes: ["image/jpeg", "image/png", "image/webp"],
};

type Sent = { name: string; input: Record<string, unknown> };

function mockClient(handler: (command: { constructor: { name: string }; input: Record<string, unknown> }) => unknown) {
  const sent: Sent[] = [];
  return {
    sent,
    client: {
      send: async (command: { constructor: { name: string }; input: Record<string, unknown> }) => {
        sent.push({ name: command.constructor.name, input: command.input });
        return handler(command);
      },
    },
  };
}

describe("S3ObjectStorage", () => {
  it("puts an object into the configured bucket only", async () => {
    const { client, sent } = mockClient(() => ({ ETag: '"etag-1"' }));
    const storage = new S3ObjectStorage(config, {
      client,
      getSignedUrl: async () => "http://signed.example/upload",
    });
    const result = await storage.putObject({
      key: "photos/org/sess/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg",
      body: Buffer.from("jpeg"),
      contentType: "image/jpeg",
      contentLength: 4,
    });
    assert.equal(result.key, "photos/org/sess/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg");
    assert.equal(result.etag, '"etag-1"');
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.name, PutObjectCommand.name);
    assert.equal(sent[0]?.input["Bucket"], "memori-abadi");
    assert.equal(sent[0]?.input["Key"], "photos/org/sess/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg");
    assert.equal(sent[0]?.input["ContentType"], "image/jpeg");
  });

  it("rejects path traversal, bad content types, and oversized objects before calling S3", async () => {
    const { client, sent } = mockClient(() => {
      throw new Error("should not be called");
    });
    const storage = new S3ObjectStorage(config, { client });
    await assert.rejects(
      () => storage.putObject({ key: "../x", body: Buffer.from("x"), contentType: "image/jpeg" }),
      StorageValidationError,
    );
    await assert.rejects(
      () =>
        storage.putObject({
          key: "photos/a.jpg",
          body: Buffer.from("x"),
          contentType: "application/pdf",
        }),
      StorageValidationError,
    );
    await assert.rejects(
      () =>
        storage.putObject({
          key: "photos/a.jpg",
          body: Buffer.from("x"),
          contentType: "image/jpeg",
          contentLength: 2048,
        }),
      StorageValidationError,
    );
    assert.equal(sent.length, 0);
  });

  it("reads, heads, deletes, and maps missing objects", async () => {
    const bodies = new Map<string, unknown>([
      [
        HeadObjectCommand.name,
        { ContentType: "image/png", ContentLength: 10, ETag: '"e"', LastModified: new Date("2026-01-01"), Metadata: { kind: "framed" } },
      ],
      [GetObjectCommand.name, { Body: Readable.from([Buffer.from("png")]), ContentType: "image/png", ContentLength: 3, ETag: '"e"' }],
      [DeleteObjectCommand.name, {}],
    ]);
    const { client } = mockClient((command) => {
      if (command.constructor.name === HeadObjectCommand.name && command.input["Key"] === "missing.jpg") {
        const err = Object.assign(new Error("missing"), { name: "NotFound", $metadata: { httpStatusCode: 404 } });
        throw err;
      }
      return bodies.get(command.constructor.name);
    });
    const storage = new S3ObjectStorage(config, { client });

    const meta = await storage.headObject("photos/a.png");
    assert.equal(meta.contentType, "image/png");
    assert.equal(meta.metadata["kind"], "framed");
    assert.equal(await storage.objectExists("photos/a.png"), true);
    assert.equal(await storage.objectExists("missing.jpg"), false);

    const got = await storage.getObject("photos/a.png");
    assert.equal(got.contentType, "image/png");
    const chunks: Buffer[] = [];
    for await (const chunk of got.body) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    assert.equal(Buffer.concat(chunks).toString("utf8"), "png");

    await storage.deleteObject("photos/a.png");
    await assert.rejects(() => storage.headObject("missing.jpg"), StorageNotFoundError);
  });

  it("creates upload and download URLs without logging them and binds content-type on upload", async () => {
    const signedCalls: Array<{ expiresIn?: number; signableHeaders?: Set<string> }> = [];
    const { client, sent } = mockClient(() => ({}));
    const storage = new S3ObjectStorage(config, {
      client,
      getSignedUrl: async (_client, _command, options) => {
        signedCalls.push(options ?? {});
        return "http://localhost:9000/memori-abadi/photos/a.jpg?X-Amz-Signature=secret";
      },
    });

    const upload = await storage.createUploadUrl({
      key: "photos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg",
      contentType: "image/jpeg",
      contentLength: 100,
      expiresInSeconds: 120,
    });
    assert.equal(upload.key, "photos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg");
    assert.equal(upload.requiredHeaders["content-type"], "image/jpeg");
    assert.ok(upload.expiresAt.getTime() > Date.now());
    assert.equal(signedCalls[0]?.expiresIn, 120);
    assert.equal(signedCalls[0]?.signableHeaders?.has("content-type"), true);
    // Presign must not perform a network put/get.
    assert.equal(sent.length, 0);

    const download = await storage.createDownloadUrl({
      key: "photos/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg",
      expiresInSeconds: 300,
    });
    assert.deepEqual(download.requiredHeaders, {});
    assert.equal(signedCalls[1]?.expiresIn, 300);
    assert.match(upload.url, /X-Amz-Signature=/);
    assert.match(download.url, /X-Amz-Signature=/);
  });
});
