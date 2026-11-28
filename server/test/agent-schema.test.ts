import { Database } from "bun:sqlite";
import { beforeEach, describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { onRequest } from "../../functions/api/db";
import type { DbPort } from "../db/port";
import { PENDING_IN_PROD, d1FromSqlite, freshSqlite, migratedSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { signTestToken } from "./token";

const MIGRATION = join(import.meta.dir, "..", "..", "migrations", "0008_agent_inbox.sql");
const PLAN_SOURCE = join(import.meta.dir, "..", "billing", "plan.ts");
const INBOX_KEY_COLUMNS = ["inbox_public_key", "inbox_private_key_enc", "inbox_key_id", "inbox_key_created_at"];
// Copied from getPlanTier in server/billing/plan.ts; the first test fails if that query changes.
const PLAN_TIER_SQL = "SELECT plan_tier FROM subscriptions WHERE user_id = ? AND status IN ('active', 'trialing') ORDER BY created_at DESC LIMIT 1";

const SECRET = "test";
const A = "user-a";
const B = "user-b";
const T = "2026-11-28T00:00:00.000Z";

function columns(db: Database, table: string): string[] {
  return (db.query("SELECT name FROM pragma_table_info(?)").all(table) as Array<{ name: string }>).map((c) => c.name);
}

function tables(db: Database): string[] {
  return (db.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Array<{ name: string }>).map((t) => t.name);
}

function plan(db: Database, sql: string, ...params: string[]): string[] {
  return (db.query(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Array<{ detail: string }>).map((r) => r.detail);
}

describe("0008_agent_inbox schema", () => {
  test("production has the migration: the snapshot carries its tables and columns and it is no longer pending", () => {
    expect(PENDING_IN_PROD).not.toContain("0008_agent_inbox.sql");
    const snapshot = freshSqlite();
    expect(tables(snapshot)).toEqual(expect.arrayContaining(["agent_inbox", "api_key_rate"]));
    expect(columns(snapshot, "user_keys")).toEqual(expect.arrayContaining(INBOX_KEY_COLUMNS));
  });

  test("user_keys gains the four nullable inbox key columns", () => {
    const db = prodWithPendingSqlite();
    expect(columns(db, "user_keys")).toEqual(expect.arrayContaining(INBOX_KEY_COLUMNS));
    const info = db.query("SELECT name, \"notnull\" AS nn FROM pragma_table_info('user_keys')").all() as Array<{ name: string; nn: number }>;
    for (const name of INBOX_KEY_COLUMNS) expect(`${name}:${info.find((c) => c.name === name)?.nn}`).toBe(`${name}:0`);
  });

  test("agent_inbox has the columns of the spec", () => {
    expect(columns(prodWithPendingSqlite(), "agent_inbox")).toEqual(["id", "user_id", "api_key_id", "inbox_key_id", "envelope", "byte_size", "created_at"]);
  });

  test("api_key_rate has the columns of the spec", () => {
    expect(columns(prodWithPendingSqlite(), "api_key_rate")).toEqual(["api_key_id", "window_start", "count"]);
  });

  test("a token_hash lookup searches idx_api_keys_token_hash", () => {
    const details = plan(migratedSqlite(), "SELECT id FROM api_keys WHERE token_hash = ?", "h");
    expect(details.join("\n")).toContain("USING INDEX idx_api_keys_token_hash");
  });

  test("control: without the migration a token_hash lookup scans api_keys", () => {
    const details = plan(migratedSqlite("0008"), "SELECT id FROM api_keys WHERE token_hash = ?", "h");
    expect(details.join("\n")).toContain("SCAN api_keys");
  });

  test("getPlanTier reads a covering index and sorts without a temp B-tree", () => {
    expect(readFileSync(PLAN_SOURCE, "utf8")).toContain(PLAN_TIER_SQL);
    const details = plan(migratedSqlite(), PLAN_TIER_SQL, A).join("\n");
    expect(details).toContain("USING COVERING INDEX idx_subscriptions_user_created");
    expect(details).not.toContain("TEMP B-TREE");
  });

  test("control: without the migration getPlanTier scans subscriptions and sorts in a temp B-tree", () => {
    const details = plan(migratedSqlite("0008"), PLAN_TIER_SQL, A).join("\n");
    expect(details).toContain("SCAN subscriptions");
    expect(details).toContain("TEMP B-TREE");
  });

  test("the inbox count searches idx_agent_inbox_user_created", () => {
    const db = migratedSqlite();
    expect(tables(db)).toContain("agent_inbox");
    const details = plan(db, "SELECT COUNT(*) FROM agent_inbox WHERE user_id = ?", A);
    expect(details.join("\n")).toContain("idx_agent_inbox_user_created");
  });

  test("the file starts with a statement and still applies with comment lines stripped", () => {
    expect(existsSync(MIGRATION)).toBe(true);
    const text = readFileSync(MIGRATION, "utf8");
    expect(text.split("\n")[0].trimStart().startsWith("--")).toBe(false);
    const stripped = text
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    const db = migratedSqlite("0008");
    db.run(stripped);
    expect(tables(db)).toEqual(expect.arrayContaining(["agent_inbox", "api_key_rate"]));
    expect(columns(db, "user_keys")).toEqual(expect.arrayContaining(INBOX_KEY_COLUMNS));
    const indexes = (db.query("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>).map((i) => i.name);
    expect(indexes).toEqual(expect.arrayContaining(["idx_api_keys_token_hash", "idx_agent_inbox_user_created", "idx_subscriptions_user_created"]));
  });
});

type Ctx = Parameters<typeof onRequest>[0];

let raw: Database;
let db: DbPort;
let tokenA: string;

async function call(table: string, action: string, extra: Record<string, unknown> = {}): Promise<{ status: number; json: unknown }> {
  const body = { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra };
  const request = new Request("http://localhost/api/db", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify(body),
  });
  const res = await onRequest({ request, env: { DB: db, JWT_SECRET: SECRET } } as unknown as Ctx);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json };
}

function ids(json: unknown): unknown[] {
  expect(Array.isArray(json)).toBe(true);
  return (json as Array<Record<string, unknown>>).map((r) => r.id);
}

function seedInbox(id: string, userId: string) {
  raw
    .query("INSERT INTO agent_inbox (id, user_id, api_key_id, inbox_key_id, envelope, byte_size, created_at) VALUES (?, ?, 'key-1', 'ik-1', 's1|p256|e|s|i|c', 15, ?)")
    .run(id, userId, T);
}

const inboxIds = () => (raw.query("SELECT id FROM agent_inbox ORDER BY id").all() as Array<{ id: string }>).map((r) => r.id);

describe("gateway policy for the 0008 tables and columns", () => {
  beforeEach(async () => {
    // The migrated database, not the tables-only snapshot: the rate-row triggers live in 0008.
    raw = migratedSqlite();
    db = d1FromSqlite(raw);
    // Seeding needs the pending tables; assert them so a missing migration fails here as an assertion.
    expect(tables(raw)).toEqual(expect.arrayContaining(["agent_inbox", "api_key_rate"]));
    for (const id of [A, B]) {
      raw
        .query("INSERT INTO profiles (id, display_name, role, forum_role, blog_role, password_hash, email, created_at, updated_at) VALUES (?, ?, 'user', 'user', NULL, 'h', ?, ?, ?)")
        .run(id, `name-${id}`, `${id}@example.com`, T, T);
    }
    seedInbox("inbox-a1", A);
    seedInbox("inbox-a2", A);
    seedInbox("inbox-b1", B);
    raw.query("INSERT INTO api_key_rate (api_key_id, window_start, count) VALUES ('key-a', 0, 3)").run();
    raw
      .query("INSERT INTO user_keys (user_id, wrapped_dek_pass, pass_salt, kdf, kdf_iterations, wrapped_dek_recovery, key_id, created_at, updated_at) VALUES (?, 'w', 's', 'pbkdf2', 1, 'r', 'k', ?, ?)")
      .run(A, T, T);
    tokenA = await signTestToken({ sub: A, email: `${A}@example.com` }, SECRET);
  });

  describe("agent_inbox through the gateway", () => {
    test("the owner selects only their own rows", async () => {
      const res = await call("agent_inbox", "select", { orderBy: [{ column: "id", ascending: true }] });
      expect(res.status).toBe(200);
      expect(ids(res.json)).toEqual(["inbox-a1", "inbox-a2"]);
    });

    test("the owner counts only their own rows", async () => {
      const res = await call("agent_inbox", "count");
      expect(res.status).toBe(200);
      expect(res.json).toBe(2);
    });

    test("the owner deletes their own row", async () => {
      const res = await call("agent_inbox", "delete", { filters: [{ col: "id", op: "eq", val: "inbox-a1" }] });
      expect(res.status).toBeLessThan(300);
      expect(inboxIds()).toEqual(["inbox-a2", "inbox-b1"]);
    });

    test("another user's row is invisible to select and delete", async () => {
      const filters = [{ col: "id", op: "eq", val: "inbox-b1" }];
      const selected = await call("agent_inbox", "select", { filters });
      expect(selected.status).toBe(200);
      expect(selected.json).toEqual([]);
      await call("agent_inbox", "delete", { filters });
      expect(inboxIds()).toContain("inbox-b1");
    });

    test("insert is refused while select is open", async () => {
      expect((await call("agent_inbox", "select")).status).toBe(200);
      const data = { id: "inbox-new", user_id: A, api_key_id: "key-1", inbox_key_id: "ik-1", envelope: "x", byte_size: 1, created_at: T };
      const res = await call("agent_inbox", "insert", { data });
      expect(res.status).toBe(403);
      expect(inboxIds()).not.toContain("inbox-new");
    });

    test("update is refused while select is open", async () => {
      expect((await call("agent_inbox", "select")).status).toBe(200);
      const res = await call("agent_inbox", "update", { data: { envelope: "forged" }, filters: [{ col: "id", op: "eq", val: "inbox-a1" }] });
      expect(res.status).toBe(403);
      expect(raw.query("SELECT envelope FROM agent_inbox WHERE id = 'inbox-a1'").get()).toEqual({ envelope: "s1|p256|e|s|i|c" });
    });
  });

  describe("api_key_rate through the gateway", () => {
    for (const [action, extra] of [
      ["select", {}],
      ["count", {}],
      ["insert", { data: { api_key_id: "key-x", window_start: 0, count: 0 } }],
      ["update", { data: { count: 0 }, filters: [{ col: "api_key_id", op: "eq", val: "key-a" }] }],
      ["upsert", { data: { api_key_id: "key-a", window_start: 0, count: 0 } }],
      ["delete", { filters: [{ col: "api_key_id", op: "eq", val: "key-a" }] }],
    ] as const) {
      test(`${action} is refused`, async () => {
        const res = await call("api_key_rate", action, extra);
        expect(res.status).toBe(403);
        expect(raw.query("SELECT api_key_id, count FROM api_key_rate").all()).toEqual([{ api_key_id: "key-a", count: 3 }]);
      });
    }
  });

  describe("api_key_rate rows follow their key", () => {
    const rateIds = () => (raw.query("SELECT api_key_id FROM api_key_rate ORDER BY api_key_id").all() as Array<{ api_key_id: string }>).map((r) => r.api_key_id);
    const keyFilter = [{ col: "id", op: "eq", val: "key-a" }];

    beforeEach(() => {
      for (const [id, userId] of [["key-a", A], ["key-a2", A], ["key-b", B]]) {
        raw
          .query("INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview) VALUES (?, ?, 'agent', ?, 0, ?, 'satset_sk_...0000')")
          .run(id, userId, T, `hash-${id}`);
      }
      raw.query("INSERT INTO api_key_rate (api_key_id, window_start, count) VALUES ('key-a2', 0, 1), ('key-b', 0, 2)").run();
    });

    test("revoking a key through the gateway deletes its rate row and keeps the others", async () => {
      const res = await call("api_keys", "update", { data: { revoked: true }, filters: keyFilter });
      expect(res.status).toBe(200);
      expect(rateIds()).toEqual(["key-a2", "key-b"]);
    });

    test("deleting a key through the gateway deletes its rate row and keeps the others", async () => {
      const res = await call("api_keys", "delete", { filters: keyFilter });
      expect(res.status).toBeLessThan(300);
      expect(rateIds()).toEqual(["key-a2", "key-b"]);
    });

    test("control: renaming a key keeps its rate row", async () => {
      const res = await call("api_keys", "update", { data: { name: "renamed" }, filters: keyFilter });
      expect(res.status).toBe(200);
      expect(rateIds()).toEqual(["key-a", "key-a2", "key-b"]);
    });
  });

  describe("user_keys inbox columns through the gateway", () => {
    const fields = INBOX_KEY_COLUMNS.join(", ");

    test("the owner writes and reads back the four inbox columns", async () => {
      const data = { inbox_public_key: "pub", inbox_private_key_enc: "iv.ct", inbox_key_id: "ik-2", inbox_key_created_at: T };
      const updated = await call("user_keys", "update", { data, filters: [{ col: "user_id", op: "eq", val: A }] });
      expect(updated.status).toBe(200);
      const read = await call("user_keys", "select", { fields, filters: [{ col: "user_id", op: "eq", val: A }] });
      expect(read.status).toBe(200);
      expect(read.json).toEqual([data]);
    });
  });
});
