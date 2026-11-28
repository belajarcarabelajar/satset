// The Free plan's 50-note limit, enforced on the server: the gateway refuses a new note
// past the limit (the web create path and the Telegram inbox import both write through it),
// and the Telegram bot refuses to capture a message for a Free account already at the limit.
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { handleTelegramUpdate } from "../telegram/bot";
import { freshDb } from "./d1Sqlite";

const FREE = "user-free";
const PRO = "user-pro";
const CHAT_ID = 777002;

let db: DbPort;

function req(table: string, action: string, extra: Record<string, unknown> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra } as DbRequest;
}

const as = (id: string) => ({ id });

async function seedNotes(userId: string, count: number): Promise<void> {
  const now = new Date().toISOString();
  for (let i = 0; i < count; i++) {
    await db
      .prepare("INSERT INTO notes (id, user_id, title, timestamp, created_at, updated_at) VALUES (?, ?, 't', 1, ?, ?)")
      .bind(`${userId}-note-${i}`, userId, now, now)
      .run();
  }
}

async function subscribe(userId: string, tier: string, status: string): Promise<void> {
  await db
    .prepare("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES (?, ?, ?, ?, ?, 'live')")
    .bind(`sub-${userId}`, userId, tier, status, new Date().toISOString())
    .run();
}

async function noteCount(userId: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS cnt FROM notes WHERE user_id = ?").bind(userId).first<{ cnt: number }>();
  return row?.cnt ?? 0;
}

const newNote = (id: string) => ({ id, title: "x", content: "y", timestamp: 1 });

beforeEach(async () => {
  db = freshDb();
  await subscribe(PRO, "pro", "active");
});

describe("gateway: Free plan note limit", () => {
  test("the 50th note on Free is accepted", async () => {
    await seedNotes(FREE, 49);
    const res = await handleDb(req("notes", "insert", { data: newNote("n-50") }), as(FREE), db);
    expect(res.status).toBe(201);
    expect(await noteCount(FREE)).toBe(50);
  });

  test("the 51st note on Free is refused with note_limit and nothing is written", async () => {
    await seedNotes(FREE, 50);
    const res = await handleDb(req("notes", "insert", { data: newNote("n-51") }), as(FREE), db);
    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe("note_limit");
    expect((res.body as { error: string }).error).toContain("50 catatan");
    expect(await noteCount(FREE)).toBe(50);
  });

  test("an upsert that creates the 51st note on Free is refused", async () => {
    await seedNotes(FREE, 50);
    const res = await handleDb(req("notes", "upsert", { data: newNote("n-51") }), as(FREE), db);
    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe("note_limit");
    expect(await noteCount(FREE)).toBe(50);
  });

  test("a Free user at the limit can still edit an existing note through upsert", async () => {
    await seedNotes(FREE, 50);
    const res = await handleDb(req("notes", "upsert", { data: { ...newNote(`${FREE}-note-0`), title: "edited" } }), as(FREE), db);
    expect(res.status).toBe(201);
  });

  test("re-inserting an existing note id at the limit stays a 409 conflict", async () => {
    await seedNotes(FREE, 50);
    const res = await handleDb(req("notes", "insert", { data: newNote(`${FREE}-note-0`) }), as(FREE), db);
    expect(res.status).toBe(409);
  });

  for (const status of ["past_due", "paused"]) {
    test(`a ${status} Pro user with 50 notes can add a 51st, as the client treats them as paid`, async () => {
      const user = `user-${status}`;
      await subscribe(user, "pro", status);
      await seedNotes(user, 50);
      const res = await handleDb(req("notes", "insert", { data: newNote(`${status}-51`) }), as(user), db);
      expect(res.status).toBe(201);
    });
  }

  test("a canceled Pro subscription counts as Free for the note limit", async () => {
    const user = "user-canceled";
    await subscribe(user, "pro", "canceled");
    await seedNotes(user, 50);
    const res = await handleDb(req("notes", "insert", { data: newNote("canceled-51") }), as(user), db);
    expect(res.status).toBe(403);
  });

  test("a Pro user with 50 notes can add a 51st", async () => {
    await seedNotes(PRO, 50);
    const res = await handleDb(req("notes", "insert", { data: newNote("p-51") }), as(PRO), db);
    expect(res.status).toBe(201);
    expect(await noteCount(PRO)).toBe(51);
  });
});

describe("telegram bot: Free plan note limit", () => {
  const realFetch = globalThis.fetch;
  let sent: string[];

  beforeEach(() => {
    sent = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      if (request.url.endsWith("/sendMessage")) sent.push(String(((await request.json()) as { text?: unknown }).text));
      return Response.json({ ok: true, result: true });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  async function link(userId: string): Promise<void> {
    await db
      .prepare("INSERT INTO telegram_integrations (id, user_id, chat_id, pairing_code, paired, created_at) VALUES (?, ?, ?, NULL, 1, ?)")
      .bind(`tg-${userId}`, userId, CHAT_ID, new Date().toISOString())
      .run();
  }

  async function inboxCount(userId: string): Promise<number> {
    const row = await db.prepare("SELECT COUNT(*) AS cnt FROM telegram_inbox WHERE user_id = ?").bind(userId).first<{ cnt: number }>();
    return row?.cnt ?? 0;
  }

  const deps = () => ({
    db,
    token: "123:t",
    ocrPhoto: async () => ({ ok: false as const, reason: "failed" as const }),
  });

  test("a text message from a Free account at 50 notes is refused and not stored", async () => {
    await seedNotes(FREE, 50);
    await link(FREE);
    await handleTelegramUpdate(deps(), { update_id: 1, message: { message_id: 1, chat: { id: CHAT_ID }, text: "catatan ke-51" } });
    expect(await inboxCount(FREE)).toBe(0);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("50 catatan");
  });

  test("a photo from a Free account at 50 notes is refused before OCR runs", async () => {
    await seedNotes(FREE, 50);
    await link(FREE);
    let ocrCalls = 0;
    const withOcr = { ...deps(), ocrPhoto: async () => (ocrCalls++, { ok: true as const, text: "x" }) };
    await handleTelegramUpdate(withOcr, {
      update_id: 2,
      message: { message_id: 2, chat: { id: CHAT_ID }, photo: [{ file_id: "f", file_size: 10 }] },
    });
    expect(ocrCalls).toBe(0);
    expect(await inboxCount(FREE)).toBe(0);
    expect(sent[0]).toContain("50 catatan");
  });

  test("a Pro account with 50 notes still captures the message", async () => {
    await seedNotes(PRO, 50);
    await link(PRO);
    await handleTelegramUpdate(deps(), { update_id: 3, message: { message_id: 3, chat: { id: CHAT_ID }, text: "catatan ke-51" } });
    expect(await inboxCount(PRO)).toBe(1);
  });
});
