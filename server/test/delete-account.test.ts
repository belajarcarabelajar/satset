// delete-account: the real handler on the production schema snapshot. Nothing is stubbed
// except, in one test, a single failing statement.
import { describe, expect, it } from "bun:test";
import type { Database, SQLQueryBindings } from "bun:sqlite";
import type { DbPort, DbStatement } from "../db/port";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { callFunction } from "./aiHarness";
import { signTestToken } from "./token";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";

const LEAVING = "user-leaving-id";
const STAYING = "user-staying-id";

/** Tables whose rows of the deleted user must be gone. */
const DELETED = [
  "active_api_keys",
  "agent_inbox",
  "ai_cache",
  "api_keys",
  "deleted_notes",
  "forum_read_status",
  "forum_xp_tracking",
  "note_import_log",
  "notes",
  "notifications",
  "onboarding_surveys",
  "shared_notes",
  "telegram_inbox",
  "telegram_integrations",
  "user_achievements",
  "user_keys",
  "user_stats",
  "user_usage",
];

/** Tables that keep the user's rows: billing records, and forum and team content the owner has not decided on. */
const KEPT = ["subscriptions", "forum_replies", "forum_threads", "team_members"];

interface Column {
  name: string;
  type: string;
}

function columns(sqlite: Database, table: string): Column[] {
  return sqlite.query(`PRAGMA table_info(${table})`).all() as Column[];
}

// Columns with a CHECK list take a value from that list; any other text would fail the insert.
const CHECKED_COLUMNS: Record<string, SQLQueryBindings> = { "api_keys.scope": "inbox" };

/** One row for `userId` with every column filled, unique per user so keys never collide. */
function seedRow(sqlite: Database, table: string, userId: string): void {
  const cols = columns(sqlite, table);
  const values: SQLQueryBindings[] = cols.map((column) => {
    if (column.name === "user_id") return userId;
    const fixed = CHECKED_COLUMNS[`${table}.${column.name}`];
    if (fixed !== undefined) return fixed;
    const type = column.type.toUpperCase();
    if (type === "INTEGER" || type === "REAL") return 1;
    return `${column.name}-${userId}`;
  });
  sqlite
    .query(`INSERT INTO ${table} (${cols.map((column) => column.name).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`)
    .run(...values);
}

function seedProfile(sqlite: Database, userId: string): void {
  sqlite
    .query("INSERT INTO profiles (id, forum_role, role, email) VALUES (?, 'member', 'user', ?)")
    .run(userId, `${userId}@example.com`);
}

function seeded(): Database {
  const sqlite = prodWithPendingSqlite();
  for (const userId of [LEAVING, STAYING]) {
    seedProfile(sqlite, userId);
    for (const table of [...DELETED, ...KEPT]) seedRow(sqlite, table, userId);
  }
  return sqlite;
}

function rows(sqlite: Database, table: string, userId: string): number {
  const row = sqlite.query(`SELECT COUNT(*) AS n FROM ${table} WHERE user_id = ?`).get(userId) as { n: number };
  return row.n;
}

function profiles(sqlite: Database, userId: string): number {
  const row = sqlite.query("SELECT COUNT(*) AS n FROM profiles WHERE id = ?").get(userId) as { n: number };
  return row.n;
}

const deleteAccount = (sqlite: Database, env: Record<string, unknown> = {}): Promise<Response> =>
  callFunction("delete-account", sqlite, { confirmEmail: `${LEAVING}@example.com` }, env, LEAVING);

const deleteWith = (sqlite: Database, body: Record<string, unknown>): Promise<Response> =>
  callFunction("delete-account", sqlite, body, {}, LEAVING);

describe("delete-account confirmation: the typed email must match the profile", () => {
  for (const [label, body] of [
    ["no confirmEmail", {}],
    ["another email", { confirmEmail: `${STAYING}@example.com` }],
    ["an empty string", { confirmEmail: "" }],
    ["a non-string", { confirmEmail: 42 }],
  ] as const) {
    it(`answers 400 confirm_email_mismatch and deletes nothing for ${label}`, async () => {
      const sqlite = seeded();

      const res = await deleteWith(sqlite, body);

      expect(res.status).toBe(400);
      expect(((await res.json()) as { code: string }).code).toBe("confirm_email_mismatch");
      expect(profiles(sqlite, LEAVING)).toBe(1);
      for (const table of DELETED) expect([table, rows(sqlite, table, LEAVING)]).toEqual([table, 1]);
    });
  }

  it("accepts the email with other letter case and surrounding spaces", async () => {
    const sqlite = seeded();

    const res = await deleteWith(sqlite, { confirmEmail: `  ${LEAVING.toUpperCase()}@EXAMPLE.COM ` });

    expect(res.status).toBe(200);
    expect(profiles(sqlite, LEAVING)).toBe(0);
  });
});

describe("delete-account", () => {
  it("names every table that has a user_id column as deleted or kept", () => {
    const sqlite = prodWithPendingSqlite();
    const tables = sqlite.query("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];
    const withUserId = tables
      .map((table) => table.name)
      .filter((name) => columns(sqlite, name).some((column) => column.name === "user_id"));

    expect(withUserId.sort()).toEqual([...DELETED, ...KEPT].sort());
  });

  for (const table of DELETED) {
    it(`removes the user's rows from ${table}`, async () => {
      const sqlite = seeded();

      const res = await deleteAccount(sqlite);

      expect(res.status).toBe(200);
      expect(rows(sqlite, table, LEAVING)).toBe(0);
    });
  }

  it("removes the rate-limit rows of the user's API keys and keeps another user's", async () => {
    const sqlite = seeded();
    for (const userId of [LEAVING, STAYING]) {
      sqlite.query("INSERT INTO api_key_rate (api_key_id, window_start, count) VALUES (?, 0, 1)").run(`id-${userId}`);
    }

    const res = await deleteAccount(sqlite);

    expect(res.status).toBe(200);
    const left = (keyId: string) =>
      (sqlite.query("SELECT COUNT(*) AS n FROM api_key_rate WHERE api_key_id = ?").get(keyId) as { n: number }).n;
    expect([left(`id-${LEAVING}`), left(`id-${STAYING}`)]).toEqual([0, 1]);
  });

  it("removes the profile", async () => {
    const sqlite = seeded();

    const res = await deleteAccount(sqlite);

    expect(await res.json()).toEqual({ success: true });
    expect(profiles(sqlite, LEAVING)).toBe(0);
  });

  it("leaves another user's rows and profile alone", async () => {
    const sqlite = seeded();

    await deleteAccount(sqlite);

    for (const table of [...DELETED, ...KEPT]) expect([table, rows(sqlite, table, STAYING)]).toEqual([table, 1]);
    expect(profiles(sqlite, STAYING)).toBe(1);
  });

  it("keeps the user's billing, forum and team rows", async () => {
    const sqlite = seeded();

    await deleteAccount(sqlite);

    for (const table of KEPT) expect([table, rows(sqlite, table, LEAVING)]).toEqual([table, 1]);
  });

  it("keeps the profile when a data delete fails, so the request can be repeated", async () => {
    const sqlite = seeded();
    const real = d1FromSqlite(sqlite);
    const fail = async (): Promise<never> => {
      throw new Error("D1_ERROR: database is locked: SQLITE_BUSY");
    };
    const failing: DbStatement = { bind: () => failing, all: fail, first: fail, run: fail };
    const db: DbPort = {
      prepare: (sql: string) => (sql.includes("DELETE FROM user_usage") ? failing : real.prepare(sql)),
    };

    const res = await deleteAccount(sqlite, { DB: db });

    expect(res.status).toBe(500);
    expect(profiles(sqlite, LEAVING)).toBe(1);
  });
});

// A password account must prove a recent login (ReauthDialog signs in again): an old token alone is refused.
describe("delete-account for an account with a password", () => {
  const withPassword = (): Database => {
    const sqlite = seeded();
    sqlite.query("UPDATE profiles SET password_hash = 'hash' WHERE id = ?").run(LEAVING);
    return sqlite;
  };

  const deleteWithIat = async (sqlite: Database, iatSecAgo: number, body: Record<string, unknown> = {}): Promise<Response> => {
    const nowSec = Math.floor(Date.now() / 1000);
    const token = await signTestToken({ sub: LEAVING, email: `${LEAVING}@example.com`, iat: nowSec - iatSecAgo }, "test-secret");
    const request = new Request("https://satset.test/api/functions/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
    return handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: "test-secret" } });
  };

  it("answers 403 reauth_required for a token issued 10 minutes ago, even with the right email", async () => {
    const sqlite = withPassword();

    const res = await deleteWithIat(sqlite, 600, { confirmEmail: `${LEAVING}@example.com` });

    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe("reauth_required");
    expect(profiles(sqlite, LEAVING)).toBe(1);
  });

  it("answers 403 reauth_required for a token without iat", async () => {
    const sqlite = withPassword();
    const token = await signTestToken({ sub: LEAVING }, "test-secret");
    const request = new Request("https://satset.test/api/functions/delete-account", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: "{}",
    });
    const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
    const res = await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: "test-secret" } });

    expect(res.status).toBe(403);
    expect(profiles(sqlite, LEAVING)).toBe(1);
  });

  it("deletes with a token issued a minute ago, without a typed email", async () => {
    const sqlite = withPassword();

    const res = await deleteWithIat(sqlite, 60);

    expect(res.status).toBe(200);
    expect(profiles(sqlite, LEAVING)).toBe(0);
  });
});
