export type RateLimitResult = { ok: true } | { ok: false; retryAfterSec: number };

export type RateLimitBucket =
  | "login"
  | "device-activate"
  | "device-payment"
  | "device-heartbeat"
  | "device-logs"
  | "device-upload"
  | "device-voucher"
  | "device-pricing"
  | "midtrans-webhook"
  | "gallery-archive"
  | "gallery-media"
  | "org-invite"
  | "org-invite-accept"
  | "partner-lead";

export type RateLimitPolicy = {
  /** Maximum successful increments inside the window. */
  limit: number;
  /** Sliding/fixed window length in seconds. */
  windowSec: number;
};

export type RateLimitStore = {
  /** Atomically increment key and return the count after increment within the TTL window. */
  increment(key: string, windowSec: number): Promise<number>;
};

export const RATE_LIMIT_POLICIES: Record<RateLimitBucket, RateLimitPolicy> = {
  login: { limit: 10, windowSec: 60 },
  "device-activate": { limit: 20, windowSec: 60 },
  "device-payment": { limit: 60, windowSec: 60 },
  // Photoboxes heartbeat every 60s; allow bursts for reconnect storms.
  "device-heartbeat": { limit: 120, windowSec: 60 },
  "device-logs": { limit: 120, windowSec: 60 },
  // Authorize + complete per photo; allow bursts of multi-shot sessions.
  "device-upload": { limit: 60, windowSec: 60 },
  "device-voucher": { limit: 60, windowSec: 60 },
  "device-pricing": { limit: 60, windowSec: 60 },
  "midtrans-webhook": { limit: 120, windowSec: 60 },
  // Customer zip downloads — expensive streaming; keep tight.
  "gallery-archive": { limit: 6, windowSec: 60 },
  // Same-origin media proxy for lightbox / video canvas.
  "gallery-media": { limit: 120, windowSec: 60 },
  "org-invite": { limit: 20, windowSec: 60 },
  "org-invite-accept": { limit: 20, windowSec: 60 },
  // Public form on the home page.
  "partner-lead": { limit: 5, windowSec: 600 },
};
