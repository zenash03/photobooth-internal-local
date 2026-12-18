import type { createClient } from "redis";
import type { RateLimitStore } from "./types";

type RedisClient = ReturnType<typeof createClient>;

let shared: RedisClient | null = null;
let connecting: Promise<RedisClient> | null = null;

async function loadRedisClient(url: string): Promise<RedisClient> {
  const { createClient: create } = await import("redis");
  const client = create({ url });
  await client.connect();
  return client;
}

export async function getRedisStore(url: string): Promise<RateLimitStore> {
  if (!shared) {
    connecting ??= loadRedisClient(url)
      .then((c) => {
        shared = c;
        c.on("error", () => {
          // Drop the shared client so the next request can reconnect.
          if (shared === c) {
            shared = null;
            connecting = null;
          }
        });
        return c;
      })
      .catch((err) => {
        // Allow the next request to retry after Redis comes back up.
        connecting = null;
        throw err;
      });
    await connecting;
  }
  const client = shared!;
  return {
    async increment(key: string, windowSec: number): Promise<number> {
      const count = await client.incr(key);
      if (count === 1) {
        await client.pExpire(key, windowSec * 1000);
      }
      return count;
    },
  };
}

/** Test helper: drop the shared client reference. */
export function resetRedisStoreForTests(): void {
  shared = null;
  connecting = null;
}
