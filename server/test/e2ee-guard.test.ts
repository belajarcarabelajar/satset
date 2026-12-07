import { beforeEach, describe, expect, test } from "bun:test";
import { onRequest as notesRequest } from "../../functions/api/notes";
import type { DbPort } from "../db/port";
import { LEGACY_CIPHERTEXT_SQL } from "../policy/e2ee";
import { handleDb } from "../policy/gateway";
import { migratedDb } from "./d1Sqlite";
import { signTestToken } from "./token";

const SECRET = "test";
const A = "user-a";
const B = "user-b";
// Same shapes as apps/web/src/lib/e2ee/keys.ts (v3) and apps/web/src/lib/encryption.ts (v2): four `|` parts.
const V3_TITLE = "v3|key-a|aXY=|dGl0bGU=";
const V3_CONTENT = "v3|key-a|aXYy|Y29udGVudA==";
const V2_TITLE = "v2|c2FsdA==|aXY=|dGl0bGU=";
const V2_CONTENT = "v2|c2FsdA==|aXYy|Y29udGVudA==";
const PLAIN = "catatan polos";

let db: DbPort;
let tokenA: string;

type NotesCtx = Parameters<typeof notesRequest>[0];

const keysFor = (keyId: string) => ({
  wrapped_dek_pass: "wrapped-by-pass",
  pass_salt: "c2FsdA==",
  kdf: "PBKDF2-SHA256",
  kdf_iterations: 600000,
  wrapped_dek_recovery: "wrapped-by-recovery",
  key_id: keyId,
});

function body(res: { body: unknown }): Record<string, unknown> {
  return res.body as Record<string, unknown>;
}

async function createKeys(userId: string) {
  const res = await handleDb({ table: "user_keys", action: "insert", data: { user_id: userId, ...keysFor(`key-${userId}`) } }, { id: userId }, db);
  expect(res.status).toBe(201);
}

async function seedNote(id: string, title: string, content: string | null, version: string | null = "v2") {
  await db
    .prepare(
      "INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, created_at, updated_at, encrypted, encryption_version) VALUES (?, ?, ?, ?, 0, '[]', 0, 1, '2026-01-01', '2026-01-01', 1, ?)",
    )
    .bind(id, A, title, content, version)
    .run();
}

async function migratedAt(userId: string): Promise<unknown> {
  const res = await handleDb({ table: "user_keys", action: "select", fields: "user_id,migrated_at", filters: [] }, { id: userId }, db);
  expect(res.status).toBe(200);
  const rows = res.body as Array<Record<string, unknown>>;
  expect(rows).toHaveLength(1);
  return rows[0].migrated_at;
}

async function salt(userId: string): Promise<unknown> {
  const row = await db.prepare("SELECT encryption_salt FROM profiles WHERE id = ?").bind(userId).first<{ encryption_salt: unknown }>();
  return row?.encryption_salt;
}

const completeMigration = (userId: string) => handleDb({ action: "rpc", fn: "e2ee_complete_migration", args: {} }, { id: userId }, db);

async function notesApi(method: "POST" | "PUT", note: Record<string, unknown>): Promise<Response> {
  const request = new Request("http://localhost/api/notes", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}` },
    body: JSON.stringify(note),
  });
  return notesRequest({ request, env: { DB: db, JWT_SECRET: SECRET } } as unknown as NotesCtx);
}

async function migrateA() {
  await createKeys(A);
  await seedNote("done", V3_TITLE, V3_CONTENT, "v1");
  const res = await completeMigration(A);
  expect(res.status).toBe(200);
}

beforeEach(async () => {
  db = migratedDb();
  for (const id of [A, B]) {
    await db
      .prepare("INSERT INTO profiles (id, forum_role, role, encryption_salt) VALUES (?, 'member', 'user', 'old-salt')")
      .bind(id)
      .run();
  }
  tokenA = await signTestToken({ sub: A, email: `${A}@example.com` }, SECRET);
});

describe("user_keys policy", () => {
  test("(a) B cannot read A's user_keys row, A can", async () => {
    await createKeys(A);
    const asB = await handleDb({ table: "user_keys", action: "select", fields: "*", filters: [{ col: "user_id", op: "eq", val: A }] }, { id: B }, db);
    expect(asB.status).toBe(200);
    expect(asB.body).toEqual([]);
    const asA = await handleDb({ table: "user_keys", action: "select", fields: "*", filters: [{ col: "user_id", op: "eq", val: A }] }, { id: A }, db);
    expect((asA.body as Array<Record<string, unknown>>).map((r) => r.key_id)).toEqual([`key-${A}`]);
  });

  test("B cannot update A's user_keys row", async () => {
    await createKeys(A);
    const res = await handleDb(
      { table: "user_keys", action: "update", data: { key_id: "stolen" }, filters: [{ col: "user_id", op: "eq", val: A }] },
      { id: B },
      db,
    );
    expect(body(res).count).toBe(0);
  });

  test("a second insert for the same user is 409", async () => {
    await createKeys(A);
    const res = await handleDb({ table: "user_keys", action: "insert", data: { user_id: A, ...keysFor("key-other") } }, { id: A }, db);
    expect(res.status).toBe(409);
  });

  test("(b) A cannot write migrated_at on insert or update", async () => {
    const insert = await handleDb(
      { table: "user_keys", action: "insert", data: { user_id: A, ...keysFor("key-a"), migrated_at: "2026-01-01" } },
      { id: A },
      db,
    );
    expect(insert.status).toBe(403);
    expect(body(insert).code).toBe("column_forbidden");
    await createKeys(A);
    const update = await handleDb(
      { table: "user_keys", action: "update", data: { migrated_at: "2026-01-01" }, filters: [{ col: "user_id", op: "eq", val: A }] },
      { id: A },
      db,
    );
    expect(update.status).toBe(403);
    expect(body(update).code).toBe("column_forbidden");
    expect(await migratedAt(A)).toBeNull();
  });
});

describe("e2ee_complete_migration", () => {
  test("(c) one v2 note left is 409 legacy_notes_remaining with its count", async () => {
    await createKeys(A);
    await seedNote("v3", V3_TITLE, V3_CONTENT, "v1");
    await seedNote("legacy", V2_TITLE, V2_CONTENT);
    await seedNote("empty-content", V3_TITLE, "", "v1");
    await seedNote("null-content", V3_TITLE, null, null);
    await seedNote("unreadable", V2_TITLE, V2_CONTENT, "unreadable");
    const res = await completeMigration(A);
    expect(res.status).toBe(409);
    expect(body(res)).toMatchObject({ code: "legacy_notes_remaining", count: 1 });
    expect(await migratedAt(A)).toBeNull();
    expect(await salt(A)).toBe("old-salt");
  });

  test("a legacy note with a null encryption_version still counts", async () => {
    await createKeys(A);
    await seedNote("plain", PLAIN, "", null);
    const res = await completeMigration(A);
    expect(res.status).toBe(409);
    expect(body(res)).toMatchObject({ code: "legacy_notes_remaining", count: 1 });
  });

  // Owner decision (plan B, T19b): the legacy salt stays, so another device can
  // still open its unsynced legacy items and an unreadable note can be retried.
  test("(d) all notes v3, empty or unreadable: 200, migrated_at set, salt kept", async () => {
    await createKeys(A);
    await seedNote("v3", V3_TITLE, V3_CONTENT, "v1");
    await seedNote("empty-content", V3_TITLE, "", "v1");
    await seedNote("unreadable", V2_TITLE, V2_CONTENT, "unreadable");
    const res = await completeMigration(A);
    expect(res.status).toBe(200);
    expect(typeof (await migratedAt(A))).toBe("string");
    expect(await salt(A)).toBe("old-salt");
  });

  test("without a user_keys row the RPC is refused and the salt stays", async () => {
    await seedNote("v3", V3_TITLE, V3_CONTENT, "v1");
    const res = await completeMigration(A);
    expect(res.status).toBe(409);
    expect(await salt(A)).toBe("old-salt");
  });
});

describe("v3 write guard", () => {
  test("before migration a v2 write through /api/db is unchanged", async () => {
    await createKeys(A);
    const res = await handleDb({ table: "notes", action: "upsert", data: { id: "n1", title: V2_TITLE, content: V2_CONTENT, timestamp: 1 } }, { id: A }, db);
    expect(res.status).toBe(201);
  });

  test("(e) after migration a v2 upsert, insert or update through /api/db is 409", async () => {
    await migrateA();
    const upsert = await handleDb(
      { table: "notes", action: "upsert", data: [{ id: "ok", title: V3_TITLE, content: V3_CONTENT, timestamp: 1 }, { id: "n1", title: V3_TITLE, content: V2_CONTENT, timestamp: 1 }] },
      { id: A },
      db,
    );
    expect(upsert.status).toBe(409);
    const insert = await handleDb({ table: "notes", action: "insert", data: { id: "n2", title: PLAIN, content: "", timestamp: 1 } }, { id: A }, db);
    expect(insert.status).toBe(409);
    const update = await handleDb(
      { table: "notes", action: "update", data: { title: V2_TITLE }, filters: [{ col: "id", op: "eq", val: "done" }] },
      { id: A },
      db,
    );
    expect(update.status).toBe(409);
    const stored = await db.prepare("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?").bind(A).first<{ n: number }>();
    expect(stored?.n).toBe(1);
  });

  test("after migration v3, empty and non-text writes through /api/db pass", async () => {
    await migrateA();
    const upsert = await handleDb({ table: "notes", action: "upsert", data: { id: "n1", title: V3_TITLE, content: "", timestamp: 1 } }, { id: A }, db);
    expect(upsert.status).toBe(201);
    const pin = await handleDb({ table: "notes", action: "update", data: { pinned: 1 }, filters: [{ col: "id", op: "eq", val: "done" }] }, { id: A }, db);
    expect(pin.status).toBe(200);
  });

  test("(e) after migration a v2 note through /api/notes POST and PUT is 409", async () => {
    await migrateA();
    const post = await notesApi("POST", { id: "n1", title: V2_TITLE, content: V2_CONTENT, timestamp: 1 });
    expect(post.status).toBe(409);
    const put = await notesApi("PUT", { id: "done", title: V3_TITLE, content: PLAIN, timestamp: 1 });
    expect(put.status).toBe(409);
    const kept = await db.prepare("SELECT content FROM notes WHERE id = 'done'").first<{ content: string }>();
    expect(kept?.content).toBe(V3_CONTENT);
    expect(await db.prepare("SELECT id FROM notes WHERE id = 'n1'").first()).toBeNull();
    const ok = await notesApi("PUT", { id: "done", title: V3_TITLE, content: "", timestamp: 1 });
    expect(ok.status).toBe(200);
  });

  test("before migration /api/notes PUT still accepts v2", async () => {
    await seedNote("n1", V2_TITLE, V2_CONTENT);
    const put = await notesApi("PUT", { id: "n1", title: V2_TITLE, content: PLAIN, timestamp: 1 });
    expect(put.status).toBe(200);
  });
});

describe("search_notes", () => {
  test("the RPC is no longer registered: 403 rpc_forbidden", async () => {
    const res = await handleDb({ action: "rpc", fn: "search_notes", args: { p_search_query: "kopi" } }, { id: A }, db);
    expect(res.status).toBe(403);
    expect(body(res).code).toBe("rpc_forbidden");
  });
});

// T19b: the client migration only replaces the legacy value it read
// (apps/web/src/hooks/useE2ee.ts saveNote), filtering on title eq and content
// eq or `is null`. The gateway must accept those filters on notes.
describe("conditional migration write", () => {
  const migrate = (id: string, title: string, content: string | null) =>
    handleDb(
      {
        table: "notes",
        action: "update",
        data: { title: V3_TITLE, content: V3_CONTENT, encryption_version: "v3" },
        filters: [
          { col: "id", op: "eq", val: id },
          { col: "user_id", op: "eq", val: A },
          { col: "title", op: "eq", val: title },
          content === null ? { col: "content", op: "is", val: null } : { col: "content", op: "eq", val: content },
        ],
      },
      { id: A },
      db,
    );

  test("updates the row while title and content still hold the values read", async () => {
    await seedNote("n-same", V2_TITLE, null);
    const res = await migrate("n-same", V2_TITLE, null);
    expect(res.status).toBe(200);
    expect(body(res).count).toBe(1);
  });

  test("skips the row when another device changed it meanwhile", async () => {
    await seedNote("n-changed", V3_TITLE, V3_CONTENT, "v3");
    const res = await migrate("n-changed", V2_TITLE, PLAIN);
    expect(res.status).toBe(200);
    expect(body(res).count).toBe(0);
  });
});

// Email change is refused while any note still needs the email-derived legacy keyring.
describe("LEGACY_CIPHERTEXT_SQL", () => {
  async function legacyCount(): Promise<number | undefined> {
    const row = await db.prepare(`SELECT COUNT(*) AS cnt ${LEGACY_CIPHERTEXT_SQL}`).bind(A).first<{ cnt: number }>();
    return row?.cnt;
  }

  test("a v2 note counts", async () => {
    await seedNote("v2", V2_TITLE, V2_CONTENT);
    expect(await legacyCount()).toBe(1);
  });

  test("a v2 title with v3 content counts once", async () => {
    await seedNote("mixed", V2_TITLE, V3_CONTENT);
    expect(await legacyCount()).toBe(1);
  });

  test("a four-part v1 value counts", async () => {
    await seedNote("v1", PLAIN, "v1|a|b|c");
    expect(await legacyCount()).toBe(1);
  });

  test("plaintext, v3 and empty notes do not count", async () => {
    await seedNote("plain", PLAIN, PLAIN, null);
    await seedNote("v3", V3_TITLE, V3_CONTENT, "v3");
    await seedNote("empty", "", "", null);
    await seedNote("null-content", "", null, null);
    expect(await legacyCount()).toBe(0);
  });

  test("an unreadable v2 note does not count", async () => {
    await seedNote("unreadable", V2_TITLE, V2_CONTENT, "unreadable");
    expect(await legacyCount()).toBe(0);
  });

  test("a v1 value with two pipes and an upper-case V2 prefix do not count", async () => {
    await seedNote("short", "v1|x|y", "V2|a|b|c");
    expect(await legacyCount()).toBe(0);
  });

  test("another user's v2 note does not count", async () => {
    await db
      .prepare(
        "INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, created_at, updated_at, encrypted, encryption_version) VALUES ('b-note', ?, ?, ?, 0, '[]', 0, 1, '2026-01-01', '2026-01-01', 1, 'v2')",
      )
      .bind(B, V2_TITLE, V2_CONTENT)
      .run();
    expect(await legacyCount()).toBe(0);
  });
});
