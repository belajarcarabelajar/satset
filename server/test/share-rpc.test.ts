import { describe, expect, test } from "bun:test";
import type { Database } from "bun:sqlite";
import { clearShareKeyHex } from "../../scripts/db/clear-share-key-hex";
import { handleDb } from "../policy/gateway";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const OWNER = "user-owner";
const OTHER = "user-other";
const PAST = "2020-01-01T00:00:00.000Z";
const FUTURE = "2999-01-01T00:00:00.000Z";
const V3_TITLE = "v3|key-1|aXY=|Y3Q=";
const V3_CONTENT = "v3|key-1|aXY=|Y29udGVudA==";

function share(sqlite: Database, row: Partial<Record<string, string | number | null>>): void {
  const full = {
    id: "share-1",
    note_id: "note-1",
    user_id: OWNER,
    token: "tok-valid",
    encrypted_content: "cafe",
    nonce: "beef",
    created_at: PAST,
    expires_at: FUTURE,
    view_count: 0,
    key_hex: null,
    visibility: "public",
    team_id: null,
    ...row,
  };
  const cols = Object.keys(full);
  sqlite.query(`INSERT INTO shared_notes (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`).run(...Object.values(full));
}

function setup() {
  const sqlite = prodWithPendingSqlite();
  share(sqlite, { key_hex: "00ff" });
  share(sqlite, { id: "share-2", note_id: "note-2", token: "tok-expired", expires_at: PAST });
  share(sqlite, { id: "share-3", note_id: "note-3", token: "tok-private", visibility: "private" });
  return { sqlite, db: d1FromSqlite(sqlite) };
}

const rpc = (fn: string, args: Record<string, unknown>) => ({ action: "rpc", fn, args });

describe("get_shared_note_by_token", () => {
  test("an anonymous caller gets the ciphertext of a valid token and never key_hex", async () => {
    const { db } = setup();
    const res = await handleDb(rpc("get_shared_note_by_token", { token_val: "tok-valid" }), null, db);
    expect(res.status).toBe(200);
    const rows = res.body as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0].encrypted_content).toBe("cafe");
    expect(rows[0].nonce).toBe("beef");
    expect(rows[0]).not.toHaveProperty("key_hex");
    expect(rows[0]).not.toHaveProperty("user_id");
  });

  test("an expired token is 404", async () => {
    const { db } = setup();
    const res = await handleDb(rpc("get_shared_note_by_token", { token_val: "tok-expired" }), null, db);
    expect(res.status).toBe(404);
  });

  test("an unknown token is 404", async () => {
    const { db } = setup();
    const res = await handleDb(rpc("get_shared_note_by_token", { token_val: "nope" }), null, db);
    expect(res.status).toBe(404);
  });

  test("a private share is refused to anyone but its owner", async () => {
    const { db } = setup();
    expect((await handleDb(rpc("get_shared_note_by_token", { token_val: "tok-private" }), null, db)).status).toBe(403);
    expect((await handleDb(rpc("get_shared_note_by_token", { token_val: "tok-private" }), { id: OTHER }, db)).status).toBe(403);
    expect((await handleDb(rpc("get_shared_note_by_token", { token_val: "tok-private" }), { id: OWNER }, db)).status).toBe(200);
  });
});

describe("shared_notes table policy", () => {
  test("an insert carrying key_hex is rejected", async () => {
    const { db } = setup();
    const res = await handleDb(
      {
        action: "insert",
        table: "shared_notes",
        data: { note_id: "note-9", token: "tok-9", encrypted_content: "ct", nonce: "n", key_hex: "00ff", visibility: "public" },
      },
      { id: OWNER },
      db,
    );
    expect([400, 403]).toContain(res.status);
  });
});

describe("get_my_shared_link", () => {
  test("returns the caller's own link for the note without key_hex", async () => {
    const { db } = setup();
    const own = await handleDb(rpc("get_my_shared_link", { p_note_id: "note-1" }), { id: OWNER }, db);
    expect(own.status).toBe(200);
    const rows = own.body as Array<Record<string, unknown>>;
    expect(rows.map((r) => r.token)).toEqual(["tok-valid"]);
    expect(rows[0]).not.toHaveProperty("key_hex");
    const other = await handleDb(rpc("get_my_shared_link", { p_note_id: "note-1" }), { id: OTHER }, db);
    expect(other.body).toEqual([]);
  });
});

describe("import_shared_note", () => {
  test("stores v3 ciphertext as a note of the caller and logs the import", async () => {
    const { sqlite, db } = setup();
    const res = await handleDb(rpc("import_shared_note", { p_token: "tok-valid", p_title: V3_TITLE, p_content: V3_CONTENT }), { id: OTHER }, db);
    expect(res.status).toBe(200);
    const id = (res.body as { id: string }).id;
    const note = sqlite.query("SELECT user_id, title, content FROM notes WHERE id = ?").get(id);
    expect(note).toEqual({ user_id: OTHER, title: V3_TITLE, content: V3_CONTENT });
    expect(sqlite.query("SELECT COUNT(*) AS n FROM note_import_log WHERE user_id = ?").get(OTHER)).toEqual({ n: 1 });
  });

  test("refuses plaintext so the server never stores a readable copy", async () => {
    const { db } = setup();
    const res = await handleDb(rpc("import_shared_note", { p_token: "tok-valid", p_title: "Judul", p_content: "Isi" }), { id: OTHER }, db);
    expect(res.status).toBe(400);
  });

  test("a private share cannot be imported by anyone but its owner", async () => {
    const { sqlite, db } = setup();
    const res = await handleDb(rpc("import_shared_note", { p_token: "tok-private", p_title: V3_TITLE, p_content: V3_CONTENT }), { id: OTHER }, db);
    expect(res.status).toBe(403);
    expect(sqlite.query("SELECT COUNT(*) AS n FROM note_import_log WHERE user_id = ?").get(OTHER)).toEqual({ n: 0 });
  });

  test("an expired token is 404 and an anonymous caller is 401", async () => {
    const { db } = setup();
    const args = { p_token: "tok-expired", p_title: V3_TITLE, p_content: V3_CONTENT };
    expect((await handleDb(rpc("import_shared_note", args), { id: OTHER }, db)).status).toBe(404);
    expect((await handleDb(rpc("import_shared_note", { ...args, p_token: "tok-valid" }), null, db)).status).toBe(401);
  });
});

describe("import_shared_note and the Free plan note limit", () => {
  function seedNotes(sqlite: Database, userId: string, count: number): void {
    for (let i = 0; i < count; i++) {
      sqlite
        .query("INSERT INTO notes (id, user_id, title, timestamp, created_at, updated_at) VALUES (?, ?, 't', 1, ?, ?)")
        .run(`${userId}-note-${i}`, userId, PAST, PAST);
    }
  }
  const args = { p_token: "tok-valid", p_title: V3_TITLE, p_content: V3_CONTENT };
  const notesOf = (sqlite: Database) => sqlite.query("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?").get(OTHER);

  test("a Free caller with 50 notes is refused with note_limit and nothing is imported", async () => {
    const { sqlite, db } = setup();
    seedNotes(sqlite, OTHER, 50);
    const res = await handleDb(rpc("import_shared_note", args), { id: OTHER }, db);
    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe("note_limit");
    expect(notesOf(sqlite)).toEqual({ n: 50 });
    expect(sqlite.query("SELECT COUNT(*) AS n FROM note_import_log WHERE user_id = ?").get(OTHER)).toEqual({ n: 0 });
  });

  test("a Pro caller with 50 notes can import a 51st", async () => {
    const { sqlite, db } = setup();
    seedNotes(sqlite, OTHER, 50);
    sqlite
      .query("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES ('sub-o', ?, 'pro', 'active', ?, 'live')")
      .run(OTHER, PAST);
    const res = await handleDb(rpc("import_shared_note", args), { id: OTHER }, db);
    expect(res.status).toBe(200);
    expect(notesOf(sqlite)).toEqual({ n: 51 });
  });
});

describe("clear-share-key-hex script", () => {
  test("dry run only counts rows with a key; apply sets them to NULL", async () => {
    const { sqlite, db } = setup();
    const keyed = () => sqlite.query("SELECT COUNT(*) AS n FROM shared_notes WHERE key_hex IS NOT NULL AND key_hex <> ''").get();
    expect(await clearShareKeyHex(db, { apply: false })).toEqual({ found: 1, cleared: 0 });
    expect(keyed()).toEqual({ n: 1 });
    expect(await clearShareKeyHex(db, { apply: true })).toEqual({ found: 1, cleared: 1 });
    expect(keyed()).toEqual({ n: 0 });
  });
});
