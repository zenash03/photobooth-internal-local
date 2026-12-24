import { getRedisStore } from "./redis-store";
import { MemoryRateLimitStore } from "./memory-store";
import {
  RATE_LIMIT_POLICIES,
  type RateLimitBucket,
  type RateLimitResult,
  type RateLimitStore,
} from "./types";

export type { RateLimitBucket, RateLimitResult, RateLimitStore } from "./types";
export { RATE_LIMIT_POLICIES } from "./types";
export { MemoryRateLimitStore } from "./memory-store";

let overrideStore: RateLimitStore | null = null;
const memoryFallback = new MemoryRateLimitStore();

function readMode(): "redis" | "memory" | "off" {
  const explicit = process.env["RATE_LIMIT_MODE"]?.trim().toLowerCase();
  if (explicit === "off" || explicit === "memory" || explicit === "redis") return explicit;
  if (process.env["REDIS_URL"]) return "redis";
  if (process.env["NODE_ENV"] === "production") return "redis";
  return "memory";
}

/** Test seam: inject a store (usually MemoryRateLimitStore). */
export function setRateLimitStoreForTests(store: RateLimitStore | null): void {
  overrideStore = store;
}

export async function resolveRateLimitStore(): Promise<
  | { ok: true; store: RateLimitStore; mode: "redis" | "memory" }
  | { ok: false; reason: string }
> {
  if (overrideStore) return { ok: true, store: overrideStore, mode: "memory" };

  const mode = readMode();
  if (mode === "off") {
    return { ok: false, reason: "RATE_LIMIT_MODE=off" };
  }
  if (mode === "memory") {
    if (process.env["NODE_ENV"] === "production") {
      return {
        ok: false,
        reason: "In-memory rate limiting is not allowed when NODE_ENV=production. Set REDIS_URL.",
      };
    }
    return { ok: true, store: memoryFallback, mode: "memory" };
  }

  const url = process.env["REDIS_URL"]?.trim();
  if (!url) {
    return {
      ok: false,
      reason: "REDIS_URL is required for production rate limiting (RATE_LIMIT_MODE=redis).",
    };
  }
  try {
    const store = await getRedisStore(url);
    return { ok: true, store, mode: "redis" };
  } catch (err) {
    return {
      ok: false,
      reason: `Redis rate-limit store unavailable: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

export type EnforceArgs = {
  bucket: RateLimitBucket;
  /** Stable identity: IP, device id, email hash, order id, etc. */
  key: string;
  /** When true and Redis is missing in production, fail closed with retry. */
  required?: boolean;
};

/**
 * Enforce a per-bucket limit. Failures to reach Redis fail closed for required buckets
 * (login, activate, payments) and fail open (with a log) for softer buckets.
 */
export async function enforceRateLimit(args: EnforceArgs): Promise<RateLimitResult> {
  const policy = RATE_LIMIT_POLICIES[args.bucket];
  const required =
    args.required ??
    (args.bucket === "login" ||
      args.bucket === "device-activate" ||
      args.bucket === "device-payment" ||
      args.bucket === "device-upload");

  if (readMode() === "off") {
    if (process.env["NODE_ENV"] === "production" && required) {
      console.error(`[rate-limit] RATE_LIMIT_MODE=off is not permitted for ${args.bucket} in production`);
      return { ok: false, retryAfterSec: policy.windowSec };
    }
    return { ok: true };
  }

  const resolved = await resolveRateLimitStore();
  if (!resolved.ok) {
    if (required) {
      console.error(`[rate-limit] ${resolved.reason}`);
      return { ok: false, retryAfterSec: Math.min(30, policy.windowSec) };
    }
    console.warn(`[rate-limit] skipping ${args.bucket}: ${resolved.reason}`);
    return { ok: true };
  }

  const redisKey = `rl:${args.bucket}:${args.key}`;
  const count = await resolved.store.increment(redisKey, policy.windowSec);
  if (count > policy.limit) {
    return { ok: false, retryAfterSec: policy.windowSec };
  }
  return { ok: true };
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 128);
  }
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 128);
  return "unknown";
}

export function rateLimitResponse(retryAfterSec: number, kind: "device" | "http" = "http"): Response {
  const headers = {
    "Retry-After": String(retryAfterSec),
    "Cache-Control": "no-store",
  };
  if (kind === "device") {
    return Response.json(
      { error: { code: "RATE_LIMITED", message: `Too many requests. Retry after ${retryAfterSec}s.` } },
      { status: 429, headers },
    );
  }
  return Response.json(
    { error: "Too many requests. Please try again shortly." },
    { status: 429, headers },
  );
}

/** Login actions cannot return Response; surface a form-friendly message instead. */
export function rateLimitFormError(retryAfterSec: number): string {
  return `Too many sign-in attempts. Try again in ${retryAfterSec} seconds.`;
}
