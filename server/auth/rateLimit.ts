import type { DbPort } from "../db/port";

export const AUTH_RATE_WINDOW_MS = 15 * 60_000;
export const AUTH_LIMITS = { loginEmail: 10, loginIp: 30, signupIp: 10, account: 10 };

export interface AuthRateBucket {
  scope: string;
  value: string;
  limit: number;
}

export type AuthRateResult = { limited: false } | { limited: true; retryAfter: number };

const RATE_SQL =
  "INSERT INTO auth_rate (bucket, window_start, count) VALUES (?, ?, 1) ON CONFLICT(bucket) DO UPDATE SET " +
  "count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END, window_start = excluded.window_start RETURNING count";

async function bucketId(scope: string, value: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${scope}:${value}`)));
  let out = "";
  for (let i = 0; i < digest.length; i++) out += digest[i].toString(16).padStart(2, "0");
  return out;
}

const skipped = (error: unknown) =>
  console.log("[api/auth] rate limit skipped:", error instanceof Error ? error.name : typeof error);

// Fails open per bucket: migrations are applied by hand, and a missing or failing auth_rate table must
// not turn every login into a 500. A bucket that was counted and is over its limit still limits, even
// when another bucket's query or the prune fails. Only the error name is logged.
export async function hitAuthRate(db: DbPort, buckets: AuthRateBucket[], now: number): Promise<AuthRateResult> {
  const windowStart = now - (now % AUTH_RATE_WINDOW_MS);
  let limited = false;
  let pruned = false;
  // Every bucket is counted even after one is over, so an attacker cannot spread attempts over buckets.
  for (const { scope, value, limit } of buckets) {
    if (!value) continue;
    let row: { count: number } | null;
    try {
      row = await db.prepare(RATE_SQL).bind(await bucketId(scope, value), windowStart).first<{ count: number }>();
    } catch (error) {
      skipped(error);
      continue;
    }
    // Same as the inbox limiter: no returned row counts as over the limit.
    if (!row || row.count > limit) limited = true;
    // A count of 1 marks a new window for this bucket, which is rare enough to pay for the prune.
    if (row?.count === 1 && !pruned) {
      pruned = true;
      try {
        await db.prepare("DELETE FROM auth_rate WHERE window_start < ?").bind(windowStart).run();
      } catch (error) {
        skipped(error);
      }
    }
  }
  if (!limited) return { limited: false };
  return { limited: true, retryAfter: Math.ceil((windowStart + AUTH_RATE_WINDOW_MS - now) / 1000) };
}

export function rateLimited(retryAfter: number): Response {
  return new Response(JSON.stringify({ error: "Too many attempts. Try again later.", code: "rate_limited", retry_after: retryAfter }), {
    status: 429,
    headers: { "Content-Type": "application/json", "Retry-After": String(retryAfter) },
  });
}
