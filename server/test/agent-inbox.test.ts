import { beforeAll, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { seal } from "@satset/core";
import { hashToken } from "../../apps/web/src/utils/apiKeyUtils";
import { onRequest, onRequestPost } from "../../functions/api/agent/inbox";
import { handleAgentInbox, INBOX_CAP, LAST_USED_THROTTLE_MS, RATE_LIMIT_PER_MINUTE } from "../agent/inbox";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const NOW = Date.parse("2026-11-28T10:00:20.000Z");
const PRO = "00000000-0000-4000-8000-0000000000a1";
const FREE = "00000000-0000-4000-8000-0000000000a2";
const CREATOR = "00000000-0000-4000-8000-0000000000a3";
const TEAM = "00000000-0000-4000-8000-0000000000a4";
const TOKEN = "satset_sk_" + "ab".repeat(32);
const TITLE = "Judul-rahasia-7f3a";
const CONTENT = "Isi catatan yang hanya dibaca perangkat pengguna";
// Spec caps: 256 KB envelope, body cap one KB above it for the JSON wrapper.
const ENVELOPE_CAP = 256 * 1024;
const BODY_CAP = ENVELOPE_CAP + 1024;

let envelope: string;
beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])) as CryptoKeyPair;
  const inboxPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const payload = { v: 1, title: TITLE, content: CONTENT, labels: ["agen"], source: { client: "cli", harness: "test" }, created_at: new Date(NOW).toISOString() };
  envelope = await seal(JSON.stringify(payload), inboxPub);
});

it("uses the spec's limits", () => {
  expect([RATE_LIMIT_PER_MINUTE, INBOX_CAP, LAST_USED_THROTTLE_MS]).toEqual([30, 500, 600_000]);
});

interface Seed {
  id?: string;
  userId: string;
  token?: string;
  revoked?: number;
  expiresAt?: string | null;
  tier?: string;
  inboxKeyId?: string | null;
}

async function seedKey(sqlite: Database, o: Seed): Promise<void> {
  const iso = new Date(NOW).toISOString();
  sqlite.run("INSERT OR IGNORE INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')", [o.userId, o.userId + "@example.com"]);
  sqlite.run(
    "INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at) VALUES (?, ?, 'k', ?, ?, ?, 'abab', ?)",
    [o.id ?? "key-1", o.userId, iso, o.revoked ?? 0, await hashToken(o.token ?? TOKEN), o.expiresAt === undefined ? "2027-01-01T00:00:00.000Z" : o.expiresAt],
  );
  sqlite.run(
    "INSERT OR IGNORE INTO user_keys (user_id, wrapped_dek_pass, pass_salt, kdf, kdf_iterations, wrapped_dek_recovery, key_id, created_at, updated_at, inbox_key_id) VALUES (?, 'w', 's', 'pbkdf2', 600000, 'r', 'k1', ?, ?, ?)",
    [o.userId, iso, iso, o.inboxKeyId === undefined ? "ik1" : o.inboxKeyId],
  );
  if (o.tier) {
    sqlite.run("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES (?, ?, ?, 'active', ?, 'live')", ["sub-" + o.userId, o.userId, o.tier, iso]);
  }
}

async function proDb(extra: Partial<Seed> = {}): Promise<Database> {
  const sqlite = prodWithPendingSqlite();
  await seedKey(sqlite, { userId: PRO, tier: "pro", ...extra });
  return sqlite;
}

function req(body: unknown, auth: string | null = "Bearer " + TOKEN, headers: Record<string, string> = {}): Request {
  const h: Record<string, string> = { "content-type": "application/json", ...headers };
  if (auth) h.authorization = auth;
  return new Request("https://satset.test/api/agent/inbox", { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
}

const good = () => req({ envelope, inbox_key_id: "ik1" });

async function call(sqlite: Database, r: Request, now = NOW) {
  const res = await handleAgentInbox(r, { DB: d1FromSqlite(sqlite), CREATOR_USER_ID: CREATOR, now: () => now });
  const corsHeaders = [...res.headers.keys()].filter((name) => name.toLowerCase().startsWith("access-control-"));
  return { status: res.status, type: res.headers.get("content-type"), corsHeaders, body: (await res.json()) as Record<string, unknown> };
}

const count = (sqlite: Database, table: string) => (sqlite.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

function refusal(code: string) {
  return { error: expect.any(String), code };
}

describe("POST /api/agent/inbox: accepted writes", () => {
  it("answers 201 with exactly {id} as JSON and no CORS header", async () => {
    const s = await proDb();
    const r = await call(s, good());
    expect(r.status).toBe(201);
    expect(r.body).toEqual({ id: expect.any(String) });
    expect(Object.keys(r.body)).toEqual(["id"]);
    expect(r.type).toContain("application/json");
    expect(r.corsHeaders).toEqual([]);
  });

  it("stores the envelope as sent, with its owner, key, inbox key id, size and time", async () => {
    const s = await proDb();
    const r = await call(s, good());
    const row = s.query("SELECT * FROM agent_inbox WHERE id = ?").get(r.body.id as string);
    expect(row).toEqual({
      id: r.body.id,
      user_id: PRO,
      api_key_id: "key-1",
      inbox_key_id: "ik1",
      envelope,
      byte_size: envelope.length,
      created_at: new Date(NOW).toISOString(),
    });
  });

  it("stores no plaintext: neither the title nor the content appears anywhere in the row", async () => {
    const s = await proDb();
    const r = await call(s, good());
    const text = JSON.stringify(s.query("SELECT * FROM agent_inbox WHERE id = ?").get(r.body.id as string));
    expect(text).not.toContain(TITLE);
    expect(text).not.toContain(CONTENT);
    expect(text).not.toContain("agen");
  });

  it("accepts a Team plan, and the creator account without any subscription", async () => {
    const s = prodWithPendingSqlite();
    await seedKey(s, { userId: TEAM, tier: "team" });
    expect((await call(s, good())).status).toBe(201);
    const s2 = prodWithPendingSqlite();
    await seedKey(s2, { userId: CREATOR });
    expect((await call(s2, good())).status).toBe(201);
  });

  it("treats a key without an expiry as never expiring", async () => {
    const s = await proDb({ expiresAt: null });
    expect((await call(s, good(), Date.parse("2099-01-01T00:00:00.000Z"))).status).toBe(201);
  });
});

describe("POST /api/agent/inbox: key refusals", () => {
  it("answers 401 {error, code: invalid_key} for a missing or malformed bearer", async () => {
    const s = await proDb();
    for (const auth of [null, "Bearer sk_" + "ab".repeat(32), "Bearer satset_sk_" + "ab".repeat(31), "Token " + TOKEN]) {
      const r = await call(s, req({ envelope, inbox_key_id: "ik1" }, auth));
      expect([r.status, r.body]).toEqual([401, { error: "invalid_key", code: "invalid_key" }]);
      expect(r.corsHeaders).toEqual([]);
    }
  });

  it("answers 401 invalid_key for a well-formed token no key has", async () => {
    const s = await proDb();
    const r = await call(s, req({ envelope, inbox_key_id: "ik1" }, "Bearer satset_sk_" + "cd".repeat(32)));
    expect([r.status, r.body]).toEqual([401, { error: "invalid_key", code: "invalid_key" }]);
  });

  it("answers 401 key_revoked and never touches the rate table", async () => {
    const s = await proDb({ revoked: 1 });
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([401, refusal("key_revoked")]);
    expect(count(s, "api_key_rate")).toBe(0);
    expect(count(s, "agent_inbox")).toBe(0);
  });

  it("answers 401 key_expired once the expiry has passed, without touching the rate table", async () => {
    const s = await proDb({ expiresAt: "2026-11-28T10:00:19.999Z" });
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([401, refusal("key_expired")]);
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("answers 403 plan_required for a Free account, without touching the rate table", async () => {
    const s = prodWithPendingSqlite();
    await seedKey(s, { userId: FREE });
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([403, refusal("plan_required")]);
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("refuses the next write once the subscription drops to free", async () => {
    const s = await proDb();
    expect((await call(s, good())).status).toBe(201);
    s.run("UPDATE subscriptions SET plan_tier = 'free' WHERE user_id = ?", [PRO]);
    const r = await call(s, good(), NOW + 1000);
    expect([r.status, r.body]).toEqual([403, refusal("plan_required")]);
    expect(count(s, "agent_inbox")).toBe(1);
  });
});

describe("POST /api/agent/inbox: limits", () => {
  it("answers 429 rate_limited on the 31st write in one minute and accepts again in the next minute", async () => {
    const s = await proDb();
    for (let i = 0; i < 30; i++) expect((await call(s, good(), NOW + i * 1000)).status).toBe(201);
    const over = await call(s, good(), NOW + 39_000);
    expect([over.status, over.body]).toEqual([429, refusal("rate_limited")]);
    expect(count(s, "agent_inbox")).toBe(30);
    // NOW is 20 s into its minute, so +40 s starts the next fixed window.
    expect((await call(s, good(), NOW + 40_000)).status).toBe(201);
  });

  it("accepts the 500th unimported item and answers 429 inbox_full after it", async () => {
    const s = await proDb();
    const fill = s.prepare("INSERT INTO agent_inbox (id, user_id, api_key_id, inbox_key_id, envelope, byte_size, created_at) VALUES (?, ?, 'key-1', 'ik1', 'x', 1, ?)");
    for (let i = 0; i < 499; i++) fill.run("seed-" + i, PRO, new Date(NOW).toISOString());
    expect((await call(s, good())).status).toBe(201);
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([429, refusal("inbox_full")]);
    expect(count(s, "agent_inbox")).toBe(500);
  });

  it("answers 413 too_large from a declared length over the body cap before the key is looked up", async () => {
    const s = await proDb();
    const r = await call(s, req({ envelope, inbox_key_id: "ik1" }, "Bearer " + TOKEN, { "content-length": String(BODY_CAP + 1) }));
    expect([r.status, r.body]).toEqual([413, refusal("too_large")]);
    expect(count(s, "api_key_rate")).toBe(0);
  });

  it("answers 413 too_large for a body over the cap sent without a content-length header", async () => {
    const s = await proDb();
    // A valid envelope plus padding: only the body measurement can refuse it.
    const big = new TextEncoder().encode(JSON.stringify({ envelope, inbox_key_id: "ik1", pad: "A".repeat(BODY_CAP) }));
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(big);
        controller.close();
      },
    });
    const r0 = new Request("https://satset.test/api/agent/inbox", {
      method: "POST",
      headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" },
      body: stream,
    });
    expect(r0.headers.get("content-length")).toBeNull();
    const r = await call(s, r0);
    expect([r.status, r.body]).toEqual([413, refusal("too_large")]);
    expect(count(s, "agent_inbox")).toBe(0);
  });

  it("answers 413 too_large for an envelope over 256 KB inside a body under the body cap", async () => {
    const s = await proDb();
    const r = await call(s, req({ envelope: "s1|p256|" + "A".repeat(ENVELOPE_CAP), inbox_key_id: "ik1" }));
    expect([r.status, r.body]).toEqual([413, refusal("too_large")]);
    expect(count(s, "agent_inbox")).toBe(0);
  });
});

describe("POST /api/agent/inbox: body and inbox key", () => {
  it("answers 422 bad_envelope for a non-string envelope, a malformed one, invalid JSON, a missing inbox key id and a non-object body", async () => {
    const s = await proDb();
    const bodies: unknown[] = [
      { envelope: 42, inbox_key_id: "ik1" },
      { envelope: envelope.replace("s1|", "s2|"), inbox_key_id: "ik1" },
      { envelope: envelope.replace("|p256|", "|x25519|"), inbox_key_id: "ik1" },
      { envelope: envelope.split("|").slice(0, 5).join("|"), inbox_key_id: "ik1" },
      { envelope },
      { envelope, inbox_key_id: 7 },
      "{not json",
      "null",
      "[]",
    ];
    for (const body of bodies) {
      const r = await call(s, req(body), NOW);
      expect([r.status, r.body]).toEqual([422, refusal("bad_envelope")]);
    }
    expect(count(s, "agent_inbox")).toBe(0);
  });

  it("answers 409 inbox_key_rotated for a stale inbox key id, and stores nothing", async () => {
    const s = await proDb({ inboxKeyId: "ik2" });
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([409, refusal("inbox_key_rotated")]);
    expect(count(s, "agent_inbox")).toBe(0);
  });

  it("answers 409 inbox_key_rotated when the user has no inbox key at all", async () => {
    const s = await proDb({ inboxKeyId: null });
    const r = await call(s, good());
    expect([r.status, r.body]).toEqual([409, refusal("inbox_key_rotated")]);
    expect(count(s, "agent_inbox")).toBe(0);
  });
});

describe("POST /api/agent/inbox: last_used_at", () => {
  it("writes last_used_at on first use and at most once per 10 minutes after that", async () => {
    const s = await proDb();
    const lastUsed = () => (s.query("SELECT last_used_at FROM api_keys").get() as { last_used_at: string | null }).last_used_at;
    await call(s, good());
    expect(lastUsed()).toBe("2026-11-28T10:00:20.000Z");
    await call(s, good(), NOW + 9 * 60_000);
    expect(lastUsed()).toBe("2026-11-28T10:00:20.000Z");
    await call(s, good(), NOW + 10 * 60_000);
    expect(lastUsed()).toBe("2026-11-28T10:10:20.000Z");
  });
});

describe("Pages route /api/agent/inbox", () => {
  type Ctx = Parameters<typeof onRequest>[0];
  const ctx = (request: Request, sqlite: Database) => ({ request, env: { DB: d1FromSqlite(sqlite), CREATOR_USER_ID: CREATOR } }) as unknown as Ctx;

  it("answers 405 to GET and OPTIONS, with no CORS header", async () => {
    const s = await proDb();
    for (const method of ["GET", "OPTIONS"]) {
      const res = await onRequest(ctx(new Request("https://satset.test/api/agent/inbox", { method, headers: { Origin: "https://evil.test" } }), s));
      expect(res.status).toBe(405);
      expect([...res.headers.keys()].filter((name) => name.startsWith("access-control-"))).toEqual([]);
    }
  });

  it("passes a POST to the inbox handler with the deployment's env", async () => {
    const s = prodWithPendingSqlite();
    // The route reads the real clock, so a key with a fixed expiry date would fail after that date.
    await seedKey(s, { userId: CREATOR, expiresAt: null });
    for (const handler of [onRequest, onRequestPost]) {
      const res = await handler(ctx(good(), s));
      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ id: expect.any(String) });
    }
  });
});
