// Telegram bot: webhook, pairing, setup and photo OCR with consent. Only `fetch` (the Telegram
// Bot API and the Anthropic API) is stubbed; the real handlers, the real SDK and a real SQLite
// schema (production snapshot plus the pending migrations) run.
import { afterEach, describe, expect, it, spyOn } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { onRequest as dbHandler } from "../../functions/api/db";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { API_KEY, MESSAGES_URL, SECRET, USER_ID, callFunction, message, usage, type Reply } from "./aiHarness";
import { signTestToken } from "./token";

const BOT_TOKEN = "123456:TEST-bot-token-value";
const HOOK_SECRET = "hook_secret-1";
const CHAT_ID = 777001;
const CREATOR_ID = "00000000-0000-4000-8000-0000000000c1";
const WEBHOOK_URL = "https://satset-notetaking.pages.dev/api/functions/telegram-webhook";
const TG = `https://api.telegram.org/bot${BOT_TOKEN}`;
const MINUTE = 60_000;
// A 1x1 PNG, served as the downloaded Telegram file.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface Call {
  url: string;
  body: Record<string, unknown> | null;
}

interface NetOptions {
  anthropic?: Reply;
  getFileStatus?: number;
}

function stubNetwork(options: NetOptions = {}): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const text = request.method === "GET" ? "" : await request.text();
    calls.push({ url: request.url, body: text ? (JSON.parse(text) as Record<string, unknown>) : null });
    if (request.url.startsWith(MESSAGES_URL)) {
      const reply = options.anthropic ?? message(JSON.stringify({ text: "Belanja: susu, roti" }));
      return Response.json(reply.json, { status: reply.status ?? 200 });
    }
    if (request.url.startsWith(`https://api.telegram.org/file/bot${BOT_TOKEN}/`)) {
      return new Response(Buffer.from(PNG, "base64"), { status: 200 });
    }
    if (request.url === `${TG}/getFile`) {
      const status = options.getFileStatus ?? 200;
      if (status !== 200) return Response.json({ ok: false, description: "Bad Request: wrong file_id" }, { status });
      return Response.json({ ok: true, result: { file_id: "f", file_path: "photos/file_7.jpg" } });
    }
    if (request.url === `${TG}/getWebhookInfo`) {
      return Response.json({ ok: true, result: { url: WEBHOOK_URL, pending_update_count: 0 } });
    }
    return Response.json({ ok: true, result: true });
  }) as unknown as typeof fetch;
  return calls;
}

const tgCalls = (calls: Call[], method: string): Call[] => calls.filter((c) => c.url === `${TG}/${method}`);
const replies = (calls: Call[]): string[] => tgCalls(calls, "sendMessage").map((c) => String(c.body?.text));
const anthropicCalls = (calls: Call[]): Call[] => calls.filter((c) => c.url.startsWith(MESSAGES_URL));

const tgEnv = (extra: Record<string, unknown> = {}) => ({
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  TELEGRAM_WEBHOOK_SECRET: HOOK_SECRET,
  CREATOR_USER_ID: CREATOR_ID,
  ...extra,
});

type Handler = (context: unknown) => Promise<Response>;

/** Posts one update the way Telegram does: no Authorization header, the secret in its own header. */
async function webhook(sqlite: Database, update: unknown, secret: string | null = HOOK_SECRET): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (secret !== null) headers["X-Telegram-Bot-Api-Secret-Token"] = secret;
  const request = new Request("https://satset.test/api/functions/telegram-webhook", {
    method: "POST",
    headers,
    body: JSON.stringify(update),
  });
  return await (functionsHandler as unknown as Handler)({
    request,
    env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ANTHROPIC_API_KEY: API_KEY, ...tgEnv() },
  });
}

const setupWebhook = (sqlite: Database, action: string, userId = USER_ID, env: Record<string, unknown> = {}) =>
  callFunction("telegram-setup-webhook", sqlite, { action }, tgEnv(env), userId);

/** Calls /api/db as the client shim does (apps/web/src/integrations/supabase/client.ts). */
async function db(sqlite: Database, action: string, extra: Record<string, unknown>): Promise<Response> {
  const token = await signTestToken({ sub: USER_ID, email: "tg@example.com" }, SECRET);
  const request = new Request("http://localhost/api/db", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      table: "telegram_integrations",
      action,
      filters: [],
      data: null,
      orderBy: null,
      range: null,
      limit: null,
      fields: "*",
      ...extra,
    }),
  });
  return await (dbHandler as unknown as Handler)({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET } });
}

let nextUpdateId = 5000;
const textUpdate = (text: string, chatId = CHAT_ID, updateId = nextUpdateId++) => ({
  update_id: updateId,
  message: { message_id: updateId, date: 0, chat: { id: chatId, type: "private" }, text },
});

const SMALL = { file_id: "small", file_unique_id: "s", width: 90, height: 90, file_size: 2_000 };
const MID = { file_id: "mid", file_unique_id: "m", width: 800, height: 800, file_size: 900_000 };
const HUGE = { file_id: "huge", file_unique_id: "h", width: 2560, height: 2560, file_size: 2_500_000 };
const photoUpdate = (photo: unknown[] = [SMALL, MID, HUGE], caption?: string) => {
  const updateId = nextUpdateId++;
  return {
    update_id: updateId,
    message: { message_id: updateId, date: 0, chat: { id: CHAT_ID, type: "private" }, photo, ...(caption ? { caption } : {}) },
  };
};

function seedPaired(sqlite: Database, consent = 0, userId = USER_ID, chatId = CHAT_ID): void {
  sqlite.run(
    "INSERT INTO telegram_integrations (id, user_id, chat_id, pairing_code, paired, bot_token_hint, created_at, photo_ocr_consent) VALUES (?, ?, ?, NULL, 1, NULL, ?, ?)",
    [`int-${userId}`, userId, chatId, new Date().toISOString(), consent],
  );
}

function seedCode(sqlite: Database, code: string, ageMs: number, userId = USER_ID): void {
  sqlite.run(
    "INSERT INTO telegram_integrations (id, user_id, chat_id, pairing_code, paired, bot_token_hint, created_at) VALUES (?, ?, NULL, ?, 0, NULL, ?)",
    [`code-${code}`, userId, code, new Date(Date.now() - ageMs).toISOString()],
  );
}

const integration = (sqlite: Database, id: string) =>
  sqlite.query("SELECT * FROM telegram_integrations WHERE id = ?").get(id) as Record<string, unknown> | null;
const inbox = (sqlite: Database) =>
  sqlite.query("SELECT * FROM telegram_inbox ORDER BY created_at").all() as Record<string, unknown>[];
const notifications = (sqlite: Database) =>
  sqlite.query("SELECT * FROM notifications").all() as Record<string, unknown>[];

describe("telegram-webhook: secret and dedupe (AC-4)", () => {
  it("answers 401 without the secret header or with a wrong one, and stores nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();

    expect((await webhook(sqlite, textUpdate("halo"), null)).status).toBe(401);
    expect((await webhook(sqlite, textUpdate("halo"), "wrong")).status).toBe(401);

    expect(inbox(sqlite)).toHaveLength(0);
    expect(calls).toHaveLength(0);
  });

  it("processes an update_id once: a repeated delivery stores no second row and sends no second reply", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();
    const update = textUpdate("Catatan rapat");

    expect((await webhook(sqlite, update)).status).toBe(200);
    expect((await webhook(sqlite, update)).status).toBe(200);

    expect(inbox(sqlite)).toHaveLength(1);
    expect(replies(calls)).toHaveLength(1);
  });

  it("prunes telegram_updates rows older than 7 days in the same request", async () => {
    const sqlite = prodWithPendingSqlite();
    stubNetwork();
    sqlite.run("INSERT INTO telegram_updates (update_id, received_at) VALUES (1, ?), (2, ?)", [
      new Date(Date.now() - 8 * 24 * 60 * MINUTE).toISOString(),
      new Date(Date.now() - 6 * 24 * 60 * MINUTE).toISOString(),
    ]);

    await webhook(sqlite, textUpdate("/help"));

    const ids = (sqlite.query("SELECT update_id FROM telegram_updates ORDER BY update_id").all() as { update_id: number }[]).map((r) => r.update_id);
    expect(ids).not.toContain(1);
    expect(ids).toContain(2);
    expect(ids).toHaveLength(2);
  });
});

describe("telegram-webhook: pairing and commands (AC-4)", () => {
  it("pairs /start CODE against a fresh unpaired code and confirms in Indonesian", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCode(sqlite, "ABC234", 2 * MINUTE);
    const calls = stubNetwork();

    expect((await webhook(sqlite, textUpdate("/start abc234"))).status).toBe(200);

    const row = integration(sqlite, "code-ABC234");
    expect(row?.paired).toBe(1);
    expect(row?.chat_id).toBe(CHAT_ID);
    expect(row?.pairing_code).toBeNull();
    expect(tgCalls(calls, "sendMessage")[0].body?.chat_id).toBe(CHAT_ID);
    expect(replies(calls)[0]).toContain("Berhasil terhubung");
  });

  it("refuses a code older than 10 minutes as kedaluwarsa and leaves the row unpaired", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCode(sqlite, "OLD234", 11 * MINUTE);
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("/start OLD234"));

    const row = integration(sqlite, "code-OLD234");
    expect(row?.paired).toBe(0);
    expect(row?.chat_id).toBeNull();
    expect(replies(calls)[0]).toContain("kedaluwarsa");
  });

  it("stores a text message in telegram_inbox with a notification row and replies", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("Ide: aplikasi catatan cepat"));

    const rows = inbox(sqlite);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: USER_ID, chat_id: CHAT_ID, message_text: "Ide: aplikasi catatan cepat", processed: 0 });
    const notes = notifications(sqlite);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({
      user_id: USER_ID,
      type: "telegram",
      title: "Pesan Telegram baru",
      reference_type: "telegram_inbox",
      reference_id: rows[0].id,
      is_read: 0,
    });
    expect(replies(calls)[0]).toContain("Tersimpan");
  });

  it("cuts a text over 10,000 characters", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    stubNetwork();

    await webhook(sqlite, textUpdate("a".repeat(12_000)));

    const text = String(inbox(sqlite)[0].message_text);
    expect(text.startsWith("a".repeat(10_000))).toBe(true);
    expect(text).not.toContain("a".repeat(10_001));
  });

  it("answers an unpaired chat with pairing instructions and stores nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("halo"));

    expect(inbox(sqlite)).toHaveLength(0);
    expect(replies(calls)[0]).toContain("/start");
  });

  it("/status counts the unprocessed inbox messages", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("satu"));
    await webhook(sqlite, textUpdate("dua"));
    await webhook(sqlite, textUpdate("/status"));

    expect(replies(calls)[2]).toContain("2 catatan");
  });

  it("/logout removes the pairing", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("/logout"));

    expect(integration(sqlite, `int-${USER_ID}`)).toBeNull();
    expect(replies(calls)[0]).toContain("Logout");
  });

  it("saves a text from the creator past the Free note limit", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 0, CREATOR_ID);
    for (let i = 0; i < 50; i++) {
      sqlite.run("INSERT INTO notes (id, user_id, title, timestamp, created_at, updated_at) VALUES (?, ?, 't', 1, 'x', 'x')", [`c-${i}`, CREATOR_ID]);
    }
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("Ide dari creator"));

    expect(inbox(sqlite)).toHaveLength(1);
    expect(replies(calls)[0]).toContain("Tersimpan");
  });

  it("/help lists the commands and says voice and documents are not supported", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    await webhook(sqlite, textUpdate("/help"));

    const help = replies(calls)[0];
    for (const command of ["/start", "/status", "/logout", "/help"]) expect(help).toContain(command);
    expect(help).toContain("belum didukung");
  });

  it("answers a voice note or a document with belum didukung and stores nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite);
    const calls = stubNetwork();
    const base = { date: 0, chat: { id: CHAT_ID, type: "private" } };

    await webhook(sqlite, { update_id: nextUpdateId++, message: { ...base, message_id: 1, voice: { file_id: "v", duration: 3 } } });
    await webhook(sqlite, { update_id: nextUpdateId++, message: { ...base, message_id: 2, document: { file_id: "d", file_name: "a.pdf" } } });

    expect(inbox(sqlite)).toHaveLength(0);
    expect(replies(calls)).toHaveLength(2);
    for (const reply of replies(calls)) expect(reply).toContain("belum didukung");
    expect(tgCalls(calls, "getFile")).toHaveLength(0);
  });
});

describe("telegram-webhook: photo OCR with consent (AC-5)", () => {
  it("without consent stores a foto diterima entry and sends nothing to Anthropic", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 0);
    const calls = stubNetwork();

    await webhook(sqlite, photoUpdate());

    expect(anthropicCalls(calls)).toHaveLength(0);
    expect(tgCalls(calls, "getFile")).toHaveLength(0);
    expect(String(inbox(sqlite)[0].message_text).toLowerCase()).toContain("foto diterima");
    expect(usage(sqlite, "ai_ocr")).toBeNull();
    expect(replies(calls)[0]).toContain("Integrations");
  });

  it("with consent reads the largest PhotoSize up to 1 MB with Claude and counts ai_ocr", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 1);
    const calls = stubNetwork();

    await webhook(sqlite, photoUpdate([SMALL, MID, HUGE], "struk"));

    expect(tgCalls(calls, "getFile").map((c) => c.body?.file_id)).toEqual(["mid"]);
    const sent = anthropicCalls(calls);
    expect(sent).toHaveLength(1);
    const content = (sent[0].body?.messages as { content: { type: string; source?: unknown }[] }[])[0].content;
    expect(content.find((block) => block.type === "image")?.source).toEqual({ type: "base64", media_type: "image/jpeg", data: PNG });
    const text = String(inbox(sqlite)[0].message_text);
    expect(text).toContain("Belanja: susu, roti");
    expect(text).toContain("struk");
    expect(usage(sqlite, "ai_ocr")).toBe(1);
  });

  it("stores foto diterima, teks tidak terbaca when every PhotoSize is over 1 MB, without Anthropic", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 1);
    const calls = stubNetwork();

    await webhook(sqlite, photoUpdate([HUGE]));

    expect(anthropicCalls(calls)).toHaveLength(0);
    expect(String(inbox(sqlite)[0].message_text).toLowerCase()).toContain("teks tidak terbaca");
    expect(usage(sqlite, "ai_ocr")).toBeNull();
  });

  it("does not retry a failed Claude call, refunds ai_ocr, stores the photo note and replies", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 1);
    const calls = stubNetwork({ anthropic: { status: 500, json: { type: "error", error: { type: "api_error", message: "boom" } } } });

    expect((await webhook(sqlite, photoUpdate())).status).toBe(200);

    expect(anthropicCalls(calls)).toHaveLength(1);
    expect(usage(sqlite, "ai_ocr")).toBe(0);
    expect(String(inbox(sqlite)[0].message_text).toLowerCase()).toContain("teks tidak terbaca");
    expect(replies(calls).at(-1)).toContain("gagal");
  });

  it("stops at the free plan's 10 photos a month before calling Anthropic", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 1);
    sqlite.run(
      "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES ('u1', ?, 'ai_ocr', 10, 'monthly', '2999-01-01T00:00:00.000Z', NULL, NULL)",
      [USER_ID],
    );
    const calls = stubNetwork();

    await webhook(sqlite, photoUpdate());

    expect(anthropicCalls(calls)).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBe(10);
    expect(replies(calls).at(-1)).toContain("Kuota");
  });

  it("logs a failed download by method and status only, never the bot token", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 1);
    const calls = stubNetwork({ getFileStatus: 400 });
    const log = spyOn(console, "log");
    try {
      await webhook(sqlite, photoUpdate());
      const logged = log.mock.calls.map((args) => args.map(String).join(" ")).join("\n");
      expect(logged).toContain("getFile");
      expect(logged).not.toContain(BOT_TOKEN);
      expect(logged).not.toContain("TEST-bot-token");
    } finally {
      log.mockRestore();
    }
    expect(anthropicCalls(calls)).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBeNull();
  });
});

describe("telegram_integrations policy and telegram-pairing-code (AC-6)", () => {
  it("refuses a client insert through /api/db", async () => {
    const sqlite = prodWithPendingSqlite();

    const res = await db(sqlite, "insert", { data: { user_id: USER_ID, pairing_code: "AAAAAA", paired: 1, chat_id: CHAT_ID } });

    expect(res.status).toBe(403);
    expect(sqlite.query("SELECT COUNT(*) AS n FROM telegram_integrations").get()).toEqual({ n: 0 });
  });

  for (const [col, value] of [["paired", 1], ["chat_id", 999], ["pairing_code", "ZZZZZZ"]] as const) {
    it(`refuses a client update of ${col} through /api/db`, async () => {
      const sqlite = prodWithPendingSqlite();
      seedCode(sqlite, "ABC234", MINUTE);

      const res = await db(sqlite, "update", { data: { [col]: value }, filters: [{ col: "id", op: "eq", val: "code-ABC234" }] });

      expect(res.status).toBe(403);
      expect(integration(sqlite, "code-ABC234")).toMatchObject({ paired: 0, chat_id: null, pairing_code: "ABC234" });
    });
  }

  it("lets the owner set photo_ocr_consent through /api/db", async () => {
    const sqlite = prodWithPendingSqlite();
    seedPaired(sqlite, 0);

    const res = await db(sqlite, "update", { data: { photo_ocr_consent: 1 }, filters: [{ col: "id", op: "eq", val: `int-${USER_ID}` }] });

    expect(res.status).toBe(200);
    expect(integration(sqlite, `int-${USER_ID}`)?.photo_ocr_consent).toBe(1);
  });

  it("telegram-pairing-code replaces the caller's unpaired rows with one fresh 6-character code", async () => {
    const sqlite = prodWithPendingSqlite();
    seedCode(sqlite, "OLD234", 5 * MINUTE);
    seedCode(sqlite, "OTH234", MINUTE, "someone-else");
    const before = Date.now();

    const res = await callFunction("telegram-pairing-code", sqlite, {}, tgEnv());

    expect(res.status).toBe(200);
    const { pairing_code: code } = (await res.json()) as { pairing_code: string };
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const mine = sqlite.query("SELECT * FROM telegram_integrations WHERE user_id = ?").all(USER_ID) as Record<string, unknown>[];
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ pairing_code: code, paired: 0, chat_id: null });
    expect(Date.parse(String(mine[0].created_at))).toBeGreaterThanOrEqual(before - 1000);
    expect(integration(sqlite, "code-OTH234")).not.toBeNull();
  });

  it("a code from telegram-pairing-code pairs the chat through the webhook", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();
    const res = await callFunction("telegram-pairing-code", sqlite, {}, tgEnv());
    const { pairing_code: code } = (await res.json()) as { pairing_code: string };

    await webhook(sqlite, textUpdate(`/start ${code}`));

    const row = sqlite.query("SELECT paired, chat_id FROM telegram_integrations WHERE user_id = ?").get(USER_ID);
    expect(row).toEqual({ paired: 1, chat_id: CHAT_ID });
    expect(replies(calls)[0]).toContain("Berhasil terhubung");
  });
});

describe("telegram-setup-webhook (AC-7)", () => {
  it("check_admin answers is_admin false for a normal user", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    const res = await setupWebhook(sqlite, "check_admin");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, is_admin: false });
    expect(calls).toHaveLength(0);
  });

  it("check_admin answers is_admin true for the creator and for TELEGRAM_WEBHOOK_ADMIN_IDS", async () => {
    const sqlite = prodWithPendingSqlite();
    stubNetwork();

    expect(await (await setupWebhook(sqlite, "check_admin", CREATOR_ID)).json()).toEqual({ success: true, is_admin: true });
    expect(await (await setupWebhook(sqlite, "check_admin", CREATOR_ID, { CREATOR_USER_ID: "" })).json()).toEqual({ success: true, is_admin: false });
    const listed = await setupWebhook(sqlite, "check_admin", USER_ID, { TELEGRAM_WEBHOOK_ADMIN_IDS: `other, ${USER_ID}` });
    expect(await listed.json()).toEqual({ success: true, is_admin: true });
  });

  it("refuses setup, verify and delete to a non-admin with 403 and calls no Telegram API", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    for (const action of ["setup", "verify", "delete"]) {
      expect((await setupWebhook(sqlite, action)).status).toBe(403);
    }
    expect(calls).toHaveLength(0);
  });

  it("setup registers the pages.dev webhook with the secret and message updates only", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    const res = await setupWebhook(sqlite, "setup", CREATOR_ID);

    expect(res.status).toBe(200);
    const body = (await res.json()) as { success: boolean; webhook?: { url?: string } };
    expect(body.success).toBe(true);
    expect(body.webhook?.url).toBe(WEBHOOK_URL);
    const set = tgCalls(calls, "setWebhook");
    expect(set).toHaveLength(1);
    expect(set[0].body).toMatchObject({ url: WEBHOOK_URL, secret_token: HOOK_SECRET, allowed_updates: ["message"] });
  });

  it("verify answers success with webhook.url, and delete calls deleteWebhook", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubNetwork();

    const verify = (await (await setupWebhook(sqlite, "verify", CREATOR_ID)).json()) as { success: boolean; webhook?: { url?: string } };
    expect(verify.success).toBe(true);
    expect(verify.webhook?.url).toBe(WEBHOOK_URL);

    const removed = (await (await setupWebhook(sqlite, "delete", CREATOR_ID)).json()) as { success: boolean };
    expect(removed.success).toBe(true);
    expect(tgCalls(calls, "deleteWebhook")).toHaveLength(1);
  });
});
