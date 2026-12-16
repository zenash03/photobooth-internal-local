import type { RateLimitStore } from "./types";

/**
 * Process-local counters for unit tests and explicit local development only.
 * Never treat this as production protection — use REDIS_URL instead.
 */
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly buckets = new Map<string, { count: number; resetAt: number }>();

  async increment(key: string, windowSec: number): Promise<number> {
    const now = Date.now();
    const cur = this.buckets.get(key);
    if (!cur || cur.resetAt <= now) {
      this.buckets.set(key, { count: 1, resetAt: now + windowSec * 1000 });
      return 1;
    }
    cur.count += 1;
    return cur.count;
  }

  clear(): void {
    this.buckets.clear();
  }
}
