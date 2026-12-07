import { describe, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import type { DbPort } from "../db/port";
import { AUTH_LIMITS, AUTH_RATE_WINDOW_MS, hitAuthRate, rateLimited } from "../auth/rateLimit";
import { d1FromSqlite, freshSqlite, prodWithPendingSqlite } from "./d1Sqlite";

// 1_800_000_000_000 is a multiple of 15 minutes, so it is the start of a window.
const WINDOW_START = 1_800_000_000_000;
const IN_WINDOW = WINDOW_START + 100_500;
const NEXT_WINDOW = WINDOW_START + 900_000;

const EMAIL = "user@example.com";
const IP = "203.0.113.7";
// printf %s 'login:email:user@example.com' | sha256sum
const EMAIL_BUCKET = "80e297dc2e09e663a87073eecc14e33df5c12defde495ecaa18b57335fd1e132";
// printf %s 'login:ip:203.0.113.7' | sha256sum
const IP_BUCKET = "7117d76706dd98e2128876321135d810c70dc87b8595291eff88c574535812ea";

function setup() {
  const raw = prodWithPendingSqlite();
  return { raw, db: d1FromSqlite(raw) };
}

const rows = (raw: Database) =>
  raw.query("SELECT bucket, window_start, count FROM auth_rate ORDER BY bucket").all() as Array<{ bucket: string; window_start: number; count: number }>;

const email = (limit: number) => ({ scope: "login:email", value: EMAIL, limit });
const ip = (limit: number) => ({ scope: "login:ip", value: IP, limit });

describe("auth rate constants", () => {
  test("the window is 15 minutes and the limits match the plan", () => {
    expect(AUTH_RATE_WINDOW_MS).toBe(900_000);
    expect(AUTH_LIMITS).toEqual({ loginEmail: 10, loginIp: 30, signupIp: 10, account: 10 });
  });
});

describe("hitAuthRate", () => {
  test("attempts up to the limit are not limited", async () => {
    const { db } = setup();
    for (let i = 0; i < 3; i++) expect(await hitAuthRate(db, [email(3)], IN_WINDOW)).toEqual({ limited: false });
  });

  test("the attempt past the limit in the same window is limited until the window ends", async () => {
    const { db } = setup();
    for (let i = 0; i < 3; i++) await hitAuthRate(db, [email(3)], IN_WINDOW);
    expect(await hitAuthRate(db, [email(3)], IN_WINDOW)).toEqual({ limited: true, retryAfter: 800 });
  });

  test("the next window starts the count again", async () => {
    const { db } = setup();
    for (let i = 0; i < 4; i++) await hitAuthRate(db, [email(3)], IN_WINDOW);
    expect(await hitAuthRate(db, [email(3)], NEXT_WINDOW)).toEqual({ limited: false });
  });

  test("one bucket over its limit limits the attempt, and every bucket is still counted", async () => {
    const { raw, db } = setup();
    await hitAuthRate(db, [email(1), ip(30)], IN_WINDOW);
    expect(await hitAuthRate(db, [email(1), ip(30)], IN_WINDOW)).toEqual({ limited: true, retryAfter: 800 });
    expect(await hitAuthRate(db, [email(1), ip(30)], IN_WINDOW)).toEqual({ limited: true, retryAfter: 800 });
    expect(rows(raw).map((r) => [r.bucket, r.count])).toEqual([
      [IP_BUCKET, 3],
      [EMAIL_BUCKET, 3],
    ]);
  });

  test("the table stores only SHA-256 hex bucket ids, never the email or the IP", async () => {
    const { raw, db } = setup();
    await hitAuthRate(db, [email(10), ip(30)], IN_WINDOW);
    const stored = rows(raw);
    expect(stored.map((r) => r.bucket)).toEqual([IP_BUCKET, EMAIL_BUCKET]);
    for (const { bucket } of stored) {
      expect(bucket).toMatch(/^[0-9a-f]{64}$/);
      expect(bucket).not.toContain(EMAIL);
      expect(bucket).not.toContain(IP);
    }
    expect(stored.every((r) => r.window_start === WINDOW_START)).toBe(true);
  });

  test("a bucket starting a new window prunes rows of older windows", async () => {
    const { raw, db } = setup();
    await hitAuthRate(db, [email(10)], IN_WINDOW);
    await hitAuthRate(db, [ip(30)], NEXT_WINDOW);
    expect(rows(raw)).toEqual([{ bucket: IP_BUCKET, window_start: NEXT_WINDOW, count: 1 }]);
  });

  test("a bucket with an empty value is skipped", async () => {
    const { raw, db } = setup();
    const noIp = { scope: "login:ip", value: "", limit: 1 };
    for (let i = 0; i < 3; i++) expect(await hitAuthRate(db, [noIp], IN_WINDOW)).toEqual({ limited: false });
    expect(rows(raw)).toEqual([]);
  });
});

// Wraps the test db so the nth statement whose SQL starts with `prefix` rejects, as a transient D1 error would.
function failingNth(inner: DbPort, prefix: string, n: number): DbPort {
  let seen = 0;
  return {
    prepare(sql) {
      const statement = inner.prepare(sql);
      if (!sql.startsWith(prefix) || ++seen !== n) return statement;
      const fail = async (): Promise<never> => {
        throw new Error("D1_ERROR: transient");
      };
      const broken = { bind: () => broken, all: fail, first: fail, run: fail };
      return broken;
    },
  };
}

describe("hitAuthRate when a later query fails", () => {
  test("a counted bucket over its limit still limits when a later bucket's upsert throws", async () => {
    const { db } = setup();
    await hitAuthRate(db, [email(1)], IN_WINDOW);
    const flaky = failingNth(db, "INSERT INTO auth_rate", 2);
    expect(await hitAuthRate(flaky, [email(1), ip(30)], IN_WINDOW)).toEqual({ limited: true, retryAfter: 800 });
  });

  test("a counted bucket over its limit still limits when the prune DELETE throws", async () => {
    const { db } = setup();
    await hitAuthRate(db, [email(1)], IN_WINDOW);
    const flaky = failingNth(db, "DELETE FROM auth_rate", 1);
    expect(await hitAuthRate(flaky, [email(1), ip(30)], IN_WINDOW)).toEqual({ limited: true, retryAfter: 800 });
  });
});

describe("rateLimited", () => {
  test("answers 429 rate_limited with Retry-After", async () => {
    const res = rateLimited(800);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("800");
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect(await res.json()).toEqual({ error: "Too many attempts. Try again later.", code: "rate_limited", retry_after: 800 });
  });
});

describe("hitAuthRate without the auth_rate table", () => {
  // Migrations are applied by hand; a deploy that runs before 0009 must not turn every login into a 500.
  test("lets the request through", async () => {
    const db = d1FromSqlite(freshSqlite());
    const result = await hitAuthRate(db, [{ scope: "login:email", value: EMAIL, limit: AUTH_LIMITS.loginEmail }], IN_WINDOW);
    expect(result).toEqual({ limited: false });
  });
});
