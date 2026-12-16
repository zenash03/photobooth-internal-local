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
    connecting ??= loadRedisClient(url).then((c) => {
      shared = c;
      return c;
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
