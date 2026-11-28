import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// `.insert(x).select()` and friends: the shim keeps the write action and sets
// `returning: true`; the gateway answers with the written rows, limited to
// the columns the owner may read. shared_notes.key_hex is neither writable
// (the share key lives in the link's #k= fragment) nor readable, so it never
// comes back.
const A = "user-a";
const B = "user-b";

let db: DbPort;

// Same body the client shim sends (apps/web/src/integrations/supabase/client.ts): `fields` is always present.
function req(table: string, action: string, extra: Record<string, unknown> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra } as DbRequest;
}

const as = (id: string) => ({ id });

const share = {
  note_id: "note-1",
  token: "tok-1",
  encrypted_content: "cipher",
  nonce: "nonce-1",
  visibility: "public",
};

async function sharedRows(): Promise<Record<string, unknown>[]> {
  const { results } = await db.prepare("SELECT * FROM shared_notes").all<Record<string, unknown>>();
  return results;
}

beforeEach(() => {
  db = freshDb();
});

describe("write with returning", () => {
  test("insert answers 201 with the written row, without unreadable columns", async () => {
    const res = await handleDb(req("shared_notes", "insert", { data: share, returning: true }), as(A), db);
    expect(res.status).toBe(201);
    const rows = res.body as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(typeof rows[0].id).toBe("string");
    expect(rows[0].user_id).toBe(A);
    expect(rows[0].token).toBe("tok-1");
    expect(rows[0].view_count).toBe(0);
    expect(rows[0]).not.toHaveProperty("key_hex");
    expect((await sharedRows())[0].key_hex).toBeNull();
  });

  test("insert asking for an unreadable column is 400 and writes nothing", async () => {
    const res = await handleDb(req("shared_notes", "insert", { data: share, returning: true, fields: "id, key_hex" }), as(A), db);
    expect(res.status).toBe(400);
    expect(await sharedRows()).toEqual([]);
  });

  test("insert from the legacy shim body (fields '*', no returning) answers as before", async () => {
    const res = await handleDb(req("shared_notes", "insert", { data: { ...share, id: "s1" } }), as(A), db);
    expect(res.status).toBe(201);
    const rows = res.body as Record<string, unknown>[];
    expect(rows[0]).toMatchObject({ id: "s1", token: "tok-1", user_id: A });
  });

  test("update answers 200 with the updated rows, formatted like a select", async () => {
    await handleDb(req("notes", "insert", { data: { id: "n1", title: "old", timestamp: 1, labels: ["x"] } }), as(A), db);
    const res = await handleDb(
      req("notes", "update", { data: { title: "new", pinned: true }, filters: [{ col: "id", op: "eq", val: "n1" }], returning: true, fields: "id, title, pinned, labels" }),
      as(A),
      db,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: "n1", title: "new", pinned: true, labels: ["x"] }]);
  });

  test("update without returning still answers with the count", async () => {
    await handleDb(req("notes", "insert", { data: { id: "n1", title: "old", timestamp: 1 } }), as(A), db);
    const res = await handleDb(req("notes", "update", { data: { title: "new" }, filters: [{ col: "id", op: "eq", val: "n1" }] }), as(A), db);
    expect(res).toEqual({ status: 200, body: { success: true, count: 1 } });
  });

  test("delete answers 200 with the deleted rows, without unreadable columns", async () => {
    await handleDb(req("shared_notes", "insert", { data: share }), as(A), db);
    const res = await handleDb(
      req("shared_notes", "delete", { filters: [{ col: "note_id", op: "eq", val: "note-1" }], returning: true }),
      as(A),
      db,
    );
    expect(res.status).toBe(200);
    const rows = res.body as Record<string, unknown>[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ note_id: "note-1", token: "tok-1", user_id: A });
    expect(rows[0]).not.toHaveProperty("key_hex");
    expect(await sharedRows()).toEqual([]);
  });

  test("delete of another user's rows answers an empty list", async () => {
    await handleDb(req("shared_notes", "insert", { data: share }), as(A), db);
    const res = await handleDb(
      req("shared_notes", "delete", { filters: [{ col: "note_id", op: "eq", val: "note-1" }], returning: true }),
      as(B),
      db,
    );
    expect(res).toEqual({ status: 200, body: [] });
    expect(await sharedRows()).toHaveLength(1);
  });

  test("upsert answers 201 with the written row", async () => {
    const res = await handleDb(req("shared_notes", "upsert", { data: { ...share, id: "s1" }, returning: true, fields: "id, token" }), as(A), db);
    expect(res).toEqual({ status: 201, body: [{ id: "s1", token: "tok-1" }] });
  });

  test("upsert onto another user's pk is still 403", async () => {
    await handleDb(req("shared_notes", "insert", { data: { ...share, id: "s1" } }), as(A), db);
    const res = await handleDb(req("shared_notes", "upsert", { data: { ...share, id: "s1", token: "stolen" }, returning: true }), as(B), db);
    expect(res.status).toBe(403);
    expect((await sharedRows())[0].token).toBe("tok-1");
  });
});
