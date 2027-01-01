import { describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { hashToken } from "../../apps/web/src/utils/apiKeyUtils";
import { onRequest } from "../../functions/api/sync/[[path]]";
import type { DbPort } from "../db/port";
import { handleSync } from "../sync/api";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const NOW = Date.parse("2026-11-28T10:00:20.000Z");
const PRO = "00000000-0000-4000-8000-0000000000b1";
const FREE = "00000000-0000-4000-8000-0000000000b2";
const CREATOR = "00000000-0000-4000-8000-0000000000b3";
const TEAM = "00000000-0000-4000-8000-0000000000b4";
const OTHER = "00000000-0000-4000-8000-0000000000b5";
const TOKEN = "satset_sk_" + "cd".repeat(32);
const OTHER_TOKEN = "satset_sk_" + "ef".repeat(32);
const RECOVERY_MARKER = "RECOVERY-MARKER-9c1e";
const BASE = "https://satset.test/api/sync/";

interface Seed {
  id?: string;
  userId: string;
  token?: string;
  scope?: string;
  revoked?: number;
  expiresAt?: string | null;
  tier?: string;
  userKey?: boolean;
}

async function seedKey(sqlite: Database, o: Seed): Promise<void> {
  const iso = new Date(NOW).toISOString();
  sqlite.run("INSERT OR IGNORE INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')", [o.userId, o.userId + "@example.com"]);
  sqlite.run(
    "INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at, scope) VALUES (?, ?, 'k', ?, ?, ?, 'cdcd', ?, ?)",
    [
      o.id ?? "key-1",
      o.userId,
      iso,
      o.revoked ?? 0,
      await hashToken(o.token ?? TOKEN),
      o.expiresAt === undefined ? "2027-01-01T00:00:00.000Z" : o.expiresAt,
      o.scope ?? "notes:read",
    ],
  );
  if (o.userKey !== false) {
    sqlite.run(
      "INSERT OR IGNORE INTO user_keys (user_id, wrapped_dek_pass, pass_salt, kdf, kdf_iterations, wrapped_dek_recovery, key_id, created_at, updated_at) VALUES (?, ?, ?, 'pbkdf2-sha256', 600000, ?, ?, ?, ?)",
      [o.userId, "wrapped-" + o.userId, "salt-" + o.userId, RECOVERY_MARKER, "kid-" + o.userId, iso, iso],
    );
  }
  if (o.tier) {
    sqlite.run("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES (?, ?, ?, 'active', ?, 'live')", ["sub-" + o.userId, o.userId, o.tier, iso]);
  }
}

async function proDb(extra: Partial<Seed> = {}): Promise<Database> {
  const sqlite = prodWithPendingSqlite();
  await seedKey(sqlite, { userId: PRO, tier: "pro", ...extra });
  return sqlite;
}

interface NoteSeed {
  id: string;
  userId?: string;
  title?: string;
  content?: string | null;
  labels?: string | null;
  pinned?: number | null;
  archived?: number | null;
  encrypted?: number | null;
  updatedAt?: string;
}

function seedNote(sqlite: Database, n: NoteSeed): void {
  sqlite.run(
    "INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, created_at, updated_at, encrypted, encryption_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'v3')",
    [
      n.id,
      n.userId ?? PRO,
      n.title ?? "t-" + n.id,
      n.content === undefined ? "c-" + n.id : n.content,
      n.pinned === undefined ? 0 : n.pinned,
      n.labels === undefined ? null : n.labels,
      n.archived === undefined ? 0 : n.archived,
      1764320000000,
      "2026-11-01T00:00:00.000Z",
      n.updatedAt ?? "2026-11-20T00:00:00.000Z",
      n.encrypted === undefined ? 1 : n.encrypted,
    ],
  );
}

function req(path: string, auth: string | null = "Bearer " + TOKEN, method = "GET"): Request {
  const h: Record<string, string> = {};
  if (auth) h.authorization = auth;
  return new Request(BASE + path, { method, headers: h });
}

async function callDb(db: DbPort, r: Request, now = NOW) {
  const res = await handleSync(r, { DB: db, CREATOR_USER_ID: CREATOR, now: () => now });
  const text = await res.text();
  const corsHeaders = [...res.headers.keys()].filter((name) => name.toLowerCase().startsWith("access-control-"));
  return { status: res.status, type: res.headers.get("content-type"), allow: res.headers.get("allow"), cache: res.headers.get("cache-control"), corsHeaders, text, body: JSON.parse(text) as Record<string, unknown> };
}

const call = (sqlite: Database, r: Request, now = NOW) => callDb(d1FromSqlite(sqlite), r, now);
const count = (sqlite: Database, table: string) => (sqlite.query("SELECT COUNT(*) AS n FROM " + table).get() as { n: number }).n;
const refusal = (code: string) => ({ error: expect.any(String), code });

describe("GET /api/sync: caching", () => {
  it("marks every answer, success or refusal, Cache-Control: no-store", async () => {
    const s = await proDb();
    seedNote(s, { id: "n1" });
    for (const path of ["key", "notes", "ids", "nope"]) {
      expect((await call(s, req(path))).cache).toBe("no-store");
    }
    expect((await call(s, req("key", null))).cache).toBe("no-store");
  });
});

describe("GET /api/sync: key gates", () => {
  it("answers 401 invalid_key for a missing, malformed or unknown bearer on every route", async () => {
    const s = await proDb();
    for (const path of ["key", "notes", "ids"]) {
      for (const auth of [null, "Bearer garbage", "Token " + TOKEN, "Bearer satset_sk_" + "cd".repeat(31), "Bearer " + OTHER_TOKEN]) {
        const r = await call(s, req(path, auth));
        expect([r.status, r.body]).toEqual([401, { error: "invalid_key", code: "invalid_key" }]);
        expect(r.corsHeaders).toEqual([]);
      }
    }
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("answers 401 key_revoked without touching the rate table", async () => {
    const s = await proDb({ revoked: 1 });
    const r = await call(s, req("key"));
    expect([r.status, r.body]).toEqual([401, refusal("key_revoked")]);
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("answers 401 key_expired once the expiry has passed, and treats a null expiry as never expiring", async () => {
    const s = await proDb({ expiresAt: "2026-11-28T10:00:19.999Z" });
    const r = await call(s, req("notes"));
    expect([r.status, r.body]).toEqual([401, refusal("key_expired")]);
    expect(count(s, "api_key_rate")).toBe(0);
    const s2 = await proDb({ expiresAt: null });
    expect((await call(s2, req("notes"), Date.parse("2099-01-01T00:00:00.000Z"))).status).toBe(200);
  });

  it("answers 403 scope_forbidden to an inbox-scoped key, before the plan check and the rate counter", async () => {
    const s = await proDb({ scope: "inbox" });
    for (const path of ["key", "notes", "ids"]) {
      const r = await call(s, req(path));
      expect([r.status, r.body]).toEqual([403, refusal("scope_forbidden")]);
    }
    const s2 = prodWithPendingSqlite();
    await seedKey(s2, { userId: FREE, scope: "inbox" });
    expect((await call(s2, req("key"))).body).toEqual(refusal("scope_forbidden"));
    expect(count(s, "api_key_rate") + count(s2, "api_key_rate")).toBe(0);
  });

  it("answers 403 plan_required for a Free account, without touching the rate table", async () => {
    const s = prodWithPendingSqlite();
    await seedKey(s, { userId: FREE });
    const r = await call(s, req("key"));
    expect([r.status, r.body]).toEqual([403, refusal("plan_required")]);
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("accepts Pro, Team, and the creator account without any subscription", async () => {
    for (const seed of [{ userId: PRO, tier: "pro" }, { userId: TEAM, tier: "team" }, { userId: CREATOR }]) {
      const s = prodWithPendingSqlite();
      await seedKey(s, seed);
      const r = await call(s, req("key"));
      expect([r.status, r.body.email]).toEqual([200, seed.userId + "@example.com"]);
    }
  });

  it("answers 429 rate_limited on the 31st request in one minute across routes, and accepts again in the next minute", async () => {
    const s = await proDb();
    const paths = ["key", "notes", "ids"];
    for (let i = 0; i < 30; i++) expect((await call(s, req(paths[i % 3]), NOW + i * 1000)).status).toBe(200);
    const over = await call(s, req("ids"), NOW + 39_000);
    expect([over.status, over.body]).toEqual([429, refusal("rate_limited")]);
    // NOW is 20 s into its minute, so +40 s starts the next fixed window.
    expect((await call(s, req("ids"), NOW + 40_000)).status).toBe(200);
  });

  it("writes last_used_at on first use and at most once per 10 minutes after that", async () => {
    const s = await proDb();
    const lastUsed = () => (s.query("SELECT last_used_at FROM api_keys").get() as { last_used_at: string | null }).last_used_at;
    await call(s, req("ids"));
    expect(lastUsed()).toBe("2026-11-28T10:00:20.000Z");
    await call(s, req("ids"), NOW + 9 * 60_000);
    expect(lastUsed()).toBe("2026-11-28T10:00:20.000Z");
    await call(s, req("ids"), NOW + 10 * 60_000);
    expect(lastUsed()).toBe("2026-11-28T10:10:20.000Z");
  });
});

describe("GET /api/sync/key", () => {
  it("returns the passphrase-wrapped key of the key's owner as JSON, with no CORS header", async () => {
    const s = await proDb();
    const r = await call(s, req("key"));
    expect(r.status).toBe(200);
    expect(r.type).toContain("application/json");
    expect(r.corsHeaders).toEqual([]);
    expect(r.body).toEqual({
      email: PRO + "@example.com",
      wrapped_dek_pass: "wrapped-" + PRO,
      pass_salt: "salt-" + PRO,
      kdf: "pbkdf2-sha256",
      kdf_iterations: 600000,
      key_id: "kid-" + PRO,
    });
  });

  it("never returns the recovery-wrapped key", async () => {
    const s = await proDb();
    const r = await call(s, req("key"));
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(RECOVERY_MARKER);
    expect(r.text.toLowerCase()).not.toContain("recovery");
  });

  it("answers 404 no_user_key when the user has no key row, and still lists notes", async () => {
    const s = await proDb({ userKey: false });
    seedNote(s, { id: "n1" });
    const r = await call(s, req("key"));
    expect([r.status, r.body]).toEqual([404, refusal("no_user_key")]);
    const notes = await call(s, req("notes"));
    expect(notes.status).toBe(200);
    expect((notes.body.notes as { id: string }[]).map((n) => n.id)).toEqual(["n1"]);
  });

  it("returns the caller's key, not another user's", async () => {
    const s = await proDb();
    await seedKey(s, { id: "key-2", userId: OTHER, token: OTHER_TOKEN, tier: "pro" });
    const r = await call(s, req("key", "Bearer " + OTHER_TOKEN));
    expect([r.body.email, r.body.wrapped_dek_pass]).toEqual([OTHER + "@example.com", "wrapped-" + OTHER]);
  });
});

describe("GET /api/sync/notes", () => {
  it("returns every field the plugin reads, with booleans and a label array", async () => {
    const s = await proDb();
    seedNote(s, { id: "n1", title: "v3:t", content: "v3:c", labels: '["a","b"]', pinned: 1, archived: 0, encrypted: 1, updatedAt: "2026-11-20T01:00:00.000Z" });
    const r = await call(s, req("notes"));
    expect(r.status).toBe(200);
    expect(r.body).toEqual({
      notes: [
        {
          id: "n1",
          title: "v3:t",
          content: "v3:c",
          labels: ["a", "b"],
          pinned: true,
          archived: false,
          encrypted: true,
          created_at: "2026-11-01T00:00:00.000Z",
          updated_at: "2026-11-20T01:00:00.000Z",
          timestamp: 1764320000000,
        },
      ],
      next: null,
    });
  });

  it("turns labels stored as null, bad JSON or a non-array into an empty array, and null flags into false", async () => {
    const s = await proDb();
    seedNote(s, { id: "a", labels: null, pinned: null, archived: null, encrypted: null, updatedAt: "2026-11-20T00:00:01.000Z" });
    seedNote(s, { id: "b", labels: "{not json", updatedAt: "2026-11-20T00:00:02.000Z" });
    seedNote(s, { id: "c", labels: '"solo"', updatedAt: "2026-11-20T00:00:03.000Z" });
    seedNote(s, { id: "d", labels: "[]", updatedAt: "2026-11-20T00:00:04.000Z" });
    const r = await call(s, req("notes"));
    expect(r.status).toBe(200);
    const notes = r.body.notes as Record<string, unknown>[];
    expect(notes.map((n) => [n.id, n.labels])).toEqual([
      ["a", []],
      ["b", []],
      ["c", []],
      ["d", []],
    ]);
    expect([notes[0].pinned, notes[0].archived, notes[0].encrypted]).toEqual([false, false, false]);
  });

  it("includes archived notes and never another user's notes", async () => {
    const s = await proDb();
    await seedKey(s, { id: "key-2", userId: OTHER, token: OTHER_TOKEN, tier: "pro" });
    seedNote(s, { id: "mine-live" });
    seedNote(s, { id: "mine-archived", archived: 1 });
    seedNote(s, { id: "theirs", userId: OTHER });
    const r = await call(s, req("notes"));
    expect(r.status).toBe(200);
    expect((r.body.notes as { id: string; archived: boolean }[]).map((n) => [n.id, n.archived])).toEqual([
      ["mine-archived", true],
      ["mine-live", false],
    ]);
    expect(r.text).not.toContain("theirs");
  });

  it("pages 250 notes that mostly share one updated_at in three pages with no duplicate and no gap", async () => {
    const s = await proDb();
    await seedKey(s, { id: "key-2", userId: OTHER, token: OTHER_TOKEN, tier: "pro" });
    const ids: string[] = [];
    for (let i = 0; i < 250; i++) {
      // Ids out of insertion order; 200 notes share one updated_at.
      const id = ((i * 7919) % 1000).toString().padStart(4, "0") + "-n";
      ids.push(id);
      seedNote(s, { id, updatedAt: i < 200 ? "2026-11-20T00:00:00.000Z" : "2026-11-2" + (i % 10) + "T00:00:00.000Z" });
    }
    for (let i = 0; i < 5; i++) seedNote(s, { id: "other-" + i, userId: OTHER });
    const seen: string[] = [];
    const keys: string[] = [];
    const sizes: number[] = [];
    let after: string | null = null;
    for (let page = 0; page < 5; page++) {
      const r = await call(s, req("notes" + (after === null ? "" : "?after=" + encodeURIComponent(after))), NOW + page);
      expect(r.status).toBe(200);
      const rows = r.body.notes as { id: string; updated_at: string }[];
      sizes.push(rows.length);
      seen.push(...rows.map((n) => n.id));
      keys.push(...rows.map((n) => n.updated_at + "|" + n.id));
      after = r.body.next as string | null;
      if (rows.length === 100) expect(after).toBe(rows[99].updated_at + "|" + rows[99].id);
      if (after === null) break;
    }
    expect(sizes).toEqual([100, 100, 50]);
    expect(new Set(seen).size).toBe(250);
    expect([...seen].sort()).toEqual([...ids].sort());
    // ISO times sort as text, so the key order is the (updated_at, id) order.
    expect(keys).toEqual([...keys].sort());
  });

  it("returns only rows strictly after the cursor", async () => {
    const s = await proDb();
    seedNote(s, { id: "a", updatedAt: "2026-11-20T00:00:00.000Z" });
    seedNote(s, { id: "b", updatedAt: "2026-11-20T00:00:00.000Z" });
    seedNote(s, { id: "c", updatedAt: "2026-11-21T00:00:00.000Z" });
    const r = await call(s, req("notes?after=" + encodeURIComponent("2026-11-20T00:00:00.000Z|a")));
    expect(r.status).toBe(200);
    expect((r.body.notes as { id: string }[]).map((n) => n.id)).toEqual(["b", "c"]);
    expect(r.body.next).toBeNull();
  });

  it("answers 400 bad_cursor for an after without a separator or with an empty part", async () => {
    const s = await proDb();
    for (const after of ["", "2026-11-20T00:00:00.000Z", "|a", "2026-11-20T00:00:00.000Z|"]) {
      const r = await call(s, req("notes?after=" + encodeURIComponent(after)));
      expect([r.status, r.body]).toEqual([400, refusal("bad_cursor")]);
    }
  });
});

describe("GET /api/sync/ids", () => {
  it("lists every note id of the owner, archived included, and none of another user's", async () => {
    const s = await proDb();
    await seedKey(s, { id: "key-2", userId: OTHER, token: OTHER_TOKEN, tier: "pro" });
    seedNote(s, { id: "mine-1" });
    seedNote(s, { id: "mine-2", archived: 1 });
    seedNote(s, { id: "theirs", userId: OTHER });
    const r = await call(s, req("ids"));
    expect(r.status).toBe(200);
    expect(Object.keys(r.body)).toEqual(["ids"]);
    expect([...(r.body.ids as string[])].sort()).toEqual(["mine-1", "mine-2"]);
  });
});

describe("/api/sync: methods, paths and failures", () => {
  it("answers 405 with Allow: GET to POST, PUT, DELETE and OPTIONS", async () => {
    const s = await proDb();
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const r = await call(s, req("notes", "Bearer " + TOKEN, method));
      expect([r.status, r.allow, r.body.code]).toEqual([405, "GET", "method_not_allowed"]);
      expect(r.corsHeaders).toEqual([]);
    }
  });

  it("answers 404 not_found for an unknown subpath", async () => {
    const s = await proDb();
    for (const path of ["", "keys", "notes/extra", "recovery"]) {
      const r = await call(s, req(path));
      expect([r.status, r.body]).toEqual([404, refusal("not_found")]);
    }
  });

  it("answers 500 internal without the database's own message", async () => {
    const broken: DbPort = {
      prepare: () => {
        throw new Error("D1_ERROR: no such table: api_keys SECRET-SQL-TEXT");
      },
    };
    const r = await callDb(broken, req("notes"));
    expect([r.status, r.body]).toEqual([500, { error: "Internal error", code: "internal" }]);
    expect(r.text).not.toContain("SECRET-SQL-TEXT");
  });
});

describe("Pages route /api/sync/[[path]]", () => {
  type Ctx = Parameters<typeof onRequest>[0];
  const ctx = (request: Request, sqlite: Database) => ({ request, env: { DB: d1FromSqlite(sqlite), CREATOR_USER_ID: CREATOR } }) as unknown as Ctx;

  it("passes a GET to the sync handler with the deployment's env, creator included", async () => {
    const s = prodWithPendingSqlite();
    // The route reads the real clock, so a key with a fixed expiry date would fail after that date.
    await seedKey(s, { userId: CREATOR, expiresAt: null });
    const res = await onRequest(ctx(req("key"), s));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { email: string }).email).toBe(CREATOR + "@example.com");
  });

  it("answers 405 with Allow: GET to a POST and no CORS header", async () => {
    const s = await proDb();
    const res = await onRequest(ctx(new Request(BASE + "notes", { method: "POST", headers: { Origin: "https://evil.test", authorization: "Bearer " + TOKEN } }), s));
    expect([res.status, res.headers.get("allow")]).toEqual([405, "GET"]);
    expect([...res.headers.keys()].filter((name) => name.startsWith("access-control-"))).toEqual([]);
  });
});
