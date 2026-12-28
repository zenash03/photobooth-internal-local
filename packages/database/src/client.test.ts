import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNeonUrl, shouldUseNeonServerlessAdapter } from "./client";

const neonPooled =
  "postgresql://user:pass@ep-abc-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require";

describe("isNeonUrl", () => {
  it("detects Neon hosts", () => {
    assert.equal(isNeonUrl(neonPooled), true);
    assert.equal(isNeonUrl("postgresql://localhost:5432/app"), false);
  });
});

describe("shouldUseNeonServerlessAdapter", () => {
  const env = process.env;

  it("uses pg for Neon on long-running Node by default", () => {
    process.env = { ...env, DATABASE_DRIVER: undefined, VERCEL: undefined, AWS_LAMBDA_FUNCTION_NAME: undefined };
    assert.equal(shouldUseNeonServerlessAdapter(neonPooled), false);
    process.env = env;
  });

  it("honors DATABASE_DRIVER=neon and DATABASE_DRIVER=pg", () => {
    process.env = { ...env, DATABASE_DRIVER: "neon" };
    assert.equal(shouldUseNeonServerlessAdapter(neonPooled), true);

    process.env = { ...env, DATABASE_DRIVER: "pg" };
    assert.equal(shouldUseNeonServerlessAdapter(neonPooled), false);
    process.env = env;
  });

  it("defaults to neon driver on Vercel", () => {
    process.env = { ...env, DATABASE_DRIVER: undefined, VERCEL: "1", AWS_LAMBDA_FUNCTION_NAME: undefined };
    assert.equal(shouldUseNeonServerlessAdapter(neonPooled), true);
    process.env = env;
  });
});