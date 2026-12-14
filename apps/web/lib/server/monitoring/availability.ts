/** 24-hour availability, in 15-minute buckets, from health samples. Pure; see availability.test.ts. */

export const BUCKET_MS = 15 * 60_000;
export const WINDOW_MS = 24 * 3600_000;

export type BucketState = "online" | "degraded" | "offline" | "inactive";
export type Bucket = { start: string; end: string; state: BucketState };

const PROBLEM = new Set(["disconnected", "error"]);

export function availability(input: {
  now: Date;
  activatedAt: Date;
  /** The booth is online right now (heartbeat within the offline threshold). */
  onlineNow: boolean;
  samples: Array<{ recordedAt: Date; cameraState: string | null; printerState: string | null }>;
}): { buckets: Bucket[]; uptimePercent: number | null } {
  const end = Math.ceil(input.now.getTime() / BUCKET_MS) * BUCKET_MS;
  const start = end - WINDOW_MS;
  const count = WINDOW_MS / BUCKET_MS;
  const seen: Array<"none" | "ok" | "problem"> = new Array(count).fill("none");

  for (const s of input.samples) {
    const i = Math.floor((s.recordedAt.getTime() - start) / BUCKET_MS);
    if (i < 0 || i >= count) continue;
    const problem = PROBLEM.has(s.cameraState ?? "") || PROBLEM.has(s.printerState ?? "");
    if (problem) seen[i] = "problem";
    else if (seen[i] === "none") seen[i] = "ok";
  }

  const buckets: Bucket[] = [];
  let active = 0;
  let up = 0;
  for (let i = 0; i < count; i++) {
    const bStart = start + i * BUCKET_MS;
    const bEnd = bStart + BUCKET_MS;
    let state: BucketState;
    if (bEnd <= input.activatedAt.getTime() || bStart > input.now.getTime()) state = "inactive";
    else if (seen[i] === "problem") state = "degraded";
    else if (seen[i] === "ok") state = "online";
    else if (i === count - 1 && input.onlineNow) state = "online";
    else state = "offline";
    if (state !== "inactive") {
      active++;
      if (state !== "offline") up++;
    }
    buckets.push({ start: new Date(bStart).toISOString(), end: new Date(bEnd).toISOString(), state });
  }
  return { buckets, uptimePercent: active ? Math.round((up / active) * 1000) / 10 : null };
}
