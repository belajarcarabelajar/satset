import { beforeEach, describe, expect, test } from "bun:test";
import { onRequest as notesRequest } from "../../functions/api/notes";
import type { DbPort } from "../db/port";
import { prodWithPendingDb } from "./d1Sqlite";
import { signTestToken } from "./token";

const SECRET = "test";
const USER = "user-notes";
// ISO 8601 UTC with milliseconds, the shape /api/db writes for notes.created_at and updated_at.
const ISO_MS_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

type NotesCtx = Parameters<typeof notesRequest>[0];

let db: DbPort;
let token: string;

function notesApi(method: "GET" | "POST", note?: Record<string, unknown>): Promise<Response> {
  const request = new Request("http://localhost/api/notes", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: note === undefined ? undefined : JSON.stringify(note),
  });
  return notesRequest({ request, env: { DB: db, JWT_SECRET: SECRET } } as unknown as NotesCtx);
}

beforeEach(async () => {
  db = prodWithPendingDb();
  token = await signTestToken({ sub: USER, email: `${USER}@example.com` }, SECRET);
});

describe("POST /api/notes on the production schema", () => {
  test("creates the note with created_at and updated_at set to the current time", async () => {
    const before = Date.now();
    const post = await notesApi("POST", { id: "n-new", title: "Judul", content: "Isi", timestamp: 1 });
    const after = Date.now();
    expect(post.status).toBe(201);

    const list = await notesApi("GET");
    expect(list.status).toBe(200);
    const rows = (await list.json()) as Array<Record<string, unknown>>;
    expect(rows.map((row) => row.id)).toEqual(["n-new"]);
    const { created_at: createdAt, updated_at: updatedAt } = rows[0];
    for (const stamp of [createdAt, updatedAt]) {
      expect(stamp).toMatch(ISO_MS_UTC);
      const ms = Date.parse(stamp as string);
      expect(ms).toBeGreaterThanOrEqual(before - 1000);
      expect(ms).toBeLessThanOrEqual(after + 1000);
    }
  });
});

describe("POST /api/notes and the Free plan note limit", () => {
  async function seedNotes(count: number): Promise<void> {
    for (let i = 0; i < count; i++) {
      await db
        .prepare("INSERT INTO notes (id, user_id, title, timestamp, created_at, updated_at) VALUES (?, ?, 't', 1, 'x', 'x')")
        .bind(`seed-${i}`, USER)
        .run();
    }
  }
  const noteCount = async () =>
    (await db.prepare("SELECT COUNT(*) AS cnt FROM notes WHERE user_id = ?").bind(USER).first<{ cnt: number }>())?.cnt;

  test("a Free user with 50 notes is refused with note_limit and nothing is written", async () => {
    await seedNotes(50);
    const post = await notesApi("POST", { id: "n-51", title: "Judul", content: "Isi", timestamp: 1 });
    expect(post.status).toBe(403);
    expect(((await post.json()) as { code: string }).code).toBe("note_limit");
    expect(await noteCount()).toBe(50);
  });

  test("a Pro user with 50 notes can add a 51st", async () => {
    await seedNotes(50);
    await db
      .prepare("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES ('sub-n', ?, 'pro', 'active', 'x', 'live')")
      .bind(USER)
      .run();
    const post = await notesApi("POST", { id: "n-51", title: "Judul", content: "Isi", timestamp: 1 });
    expect(post.status).toBe(201);
    expect(await noteCount()).toBe(51);
  });
});
