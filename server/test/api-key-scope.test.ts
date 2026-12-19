// API key scope (migrations/0011_api_key_scope.sql): every key is `inbox` or `notes:read`, chosen
// at creation through /api/db and never changed; the agent inbox refuses any key that is not `inbox`.
import { describe, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import * as apiKey from "../auth/apiKey";
import { handleAgentInbox } from "../agent/inbox";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const A = "user-a";
const PRO = "00000000-0000-4000-8000-0000000000b1";
const FREE = "00000000-0000-4000-8000-0000000000b2";
const NOW = Date.parse("2026-12-19T10:00:20.000Z");
const ISO = new Date(NOW).toISOString();
const TOKEN = "satset_sk_" + "cd".repeat(32);
const SOON = new Date(NOW + 10 * 24 * 60 * 60 * 1000).toISOString();

function req(table: string, action: string, extra: Partial<DbRequest> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra } as DbRequest;
}

function gatewayDb(): Database {
  const sqlite = prodWithPendingSqlite();
  sqlite.run("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')", [A, "a@example.com"]);
  sqlite.run(
    "INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at) VALUES ('key-1', ?, 'lama', ?, 0, 'h0', 'sk_0', ?)",
    [A, ISO, SOON],
  );
  return sqlite;
}

const db = (sqlite: Database) => d1FromSqlite(sqlite);
const newKey = (extra: Record<string, unknown> = {}) => ({ name: "kunci", token_hash: "h1", token_preview: "sk_1", expires_at: new Date(Date.now() + 30 * 86_400_000).toISOString(), ...extra });
const storedScope = (sqlite: Database, id: string) => (sqlite.query("SELECT scope FROM api_keys WHERE id = ?").get(id) as { scope: string } | null)?.scope;
const byId = (id: string) => [{ col: "id", op: "eq", val: id }];

describe("api_keys.scope through /api/db", () => {
  test("an insert without scope stores inbox, and a select reads it back", async () => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "insert", { data: newKey({ id: "key-new" }) }), { id: A }, db(s));
    expect(res.status).toBe(201);
    expect(storedScope(s, "key-new")).toBe("inbox");
    const read = await handleDb(req("api_keys", "select", { fields: "id, scope", filters: byId("key-new") }), { id: A }, db(s));
    expect([read.status, read.body]).toEqual([200, [{ id: "key-new", scope: "inbox" }]]);
  });

  test("an insert may set scope notes:read", async () => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "insert", { data: newKey({ id: "key-read", scope: "notes:read" }) }), { id: A }, db(s));
    expect(res.status).toBe(201);
    expect(storedScope(s, "key-read")).toBe("notes:read");
  });

  test.each([["admin"], ["notes:write"], [""], ["INBOX"], [null], [42]])("an insert with scope %p is refused with 400 bad_value", async (scope) => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "insert", { data: newKey({ id: "key-bad", scope }) }), { id: A }, db(s));
    expect([res.status, (res.body as { code: string }).code]).toEqual([400, "bad_value"]);
    expect(storedScope(s, "key-bad")).toBeUndefined();
  });

  test.each([["notes:read"], ["inbox"], ["admin"]])("an update that sets scope to %p is refused with 403 and changes nothing", async (scope) => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "update", { data: { scope }, filters: byId("key-1") }), { id: A }, db(s));
    expect(res.status).toBe(403);
    expect(storedScope(s, "key-1")).toBe("inbox");
  });

  test("an update that sets scope next to an allowed column is refused as a whole", async () => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "update", { data: { revoked: true, scope: "inbox" }, filters: byId("key-1") }), { id: A }, db(s));
    expect(res.status).toBe(403);
    expect((s.query("SELECT revoked FROM api_keys WHERE id = 'key-1'").get() as { revoked: number }).revoked).toBe(0);
  });

  test("control: an update that only revokes a key is still accepted", async () => {
    const s = gatewayDb();
    const res = await handleDb(req("api_keys", "update", { data: { revoked: true }, filters: byId("key-1") }), { id: A }, db(s));
    expect(res.status).toBe(200);
  });

  test("the column refuses any other value even outside the gateway", () => {
    const s = gatewayDb();
    expect(() => s.run("UPDATE api_keys SET scope = 'admin' WHERE id = 'key-1'")).toThrow(/CHECK constraint failed/);
  });
});

async function seedInboxKey(sqlite: Database, userId: string, scope: string | null, opts: { tier?: string; revoked?: number } = {}): Promise<void> {
  sqlite.run("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')", [userId, userId + "@example.com"]);
  const hash = await apiKey.hashApiKey(TOKEN);
  if (scope === null) {
    sqlite.run("INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at) VALUES ('key-r', ?, 'k', ?, ?, ?, 'cdcd', ?)", [
      userId,
      ISO,
      opts.revoked ?? 0,
      hash,
      SOON,
    ]);
  } else {
    sqlite.run(
      "INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at, scope) VALUES ('key-r', ?, 'k', ?, ?, ?, 'cdcd', ?, ?)",
      [userId, ISO, opts.revoked ?? 0, hash, SOON, scope],
    );
  }
  sqlite.run(
    "INSERT INTO user_keys (user_id, wrapped_dek_pass, pass_salt, kdf, kdf_iterations, wrapped_dek_recovery, key_id, created_at, updated_at, inbox_key_id) VALUES (?, 'w', 's', 'pbkdf2', 600000, 'r', 'k1', ?, ?, 'ik1')",
    [userId, ISO, ISO],
  );
  if (opts.tier) {
    sqlite.run("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES (?, ?, ?, 'active', ?, 'live')", ["sub-" + userId, userId, opts.tier, ISO]);
  }
}

async function postInbox(sqlite: Database, body = "{not json") {
  const request = new Request("https://satset.test/api/agent/inbox", {
    method: "POST",
    headers: { authorization: "Bearer " + TOKEN, "content-type": "application/json" },
    body,
  });
  const res = await handleAgentInbox(request, { DB: d1FromSqlite(sqlite), now: () => NOW });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

const count = (sqlite: Database, table: string) => (sqlite.query(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

describe("POST /api/agent/inbox and the key scope", () => {
  test("exports the two scope names", () => {
    expect([apiKey.SCOPE_INBOX, apiKey.SCOPE_NOTES_READ]).toEqual(["inbox", "notes:read"]);
  });

  test("a notes:read key on a paid plan gets 403 scope_forbidden before the rate counter or the body is touched", async () => {
    const s = prodWithPendingSqlite();
    await seedInboxKey(s, PRO, "notes:read", { tier: "pro" });
    const r = await postInbox(s);
    expect([r.status, r.body]).toEqual([403, { error: "scope_forbidden", code: "scope_forbidden" }]);
    expect(count(s, "api_key_rate")).toBe(0);
    expect(count(s, "agent_inbox")).toBe(0);
  });

  test("a notes:read key on the Free plan gets scope_forbidden, not plan_required", async () => {
    const s = prodWithPendingSqlite();
    await seedInboxKey(s, FREE, "notes:read");
    const r = await postInbox(s);
    expect([r.status, r.body]).toEqual([403, { error: "scope_forbidden", code: "scope_forbidden" }]);
  });

  test("a revoked notes:read key still gets 401 key_revoked first", async () => {
    const s = prodWithPendingSqlite();
    await seedInboxKey(s, PRO, "notes:read", { tier: "pro", revoked: 1 });
    const r = await postInbox(s);
    expect([r.status, r.body]).toEqual([401, { error: "key_revoked", code: "key_revoked" }]);
  });

  test("control: a key created without a scope passes the scope check and reaches the body check", async () => {
    const s = prodWithPendingSqlite();
    await seedInboxKey(s, PRO, null, { tier: "pro" });
    const r = await postInbox(s);
    expect([r.status, r.body]).toEqual([422, { error: "bad_envelope", code: "bad_envelope" }]);
    expect(count(s, "api_key_rate")).toBe(1);
  });
});
