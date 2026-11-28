// invite-user: invitation email through Resend. Only `fetch` (the Resend API) is stubbed;
// the real handler and a real SQLite schema run.
import { afterEach, describe, expect, it, spyOn } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";
import { SECRET, USER_ID, callFunction, usage } from "./aiHarness";
import { signTestToken } from "./token";

const RESEND_KEY = "test-resend-key";
const INVITEE = "teman@example.com";
const AUTH_LINK = "https://satset.belajarcarabelajar.com/auth";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface ResendBody {
  from: string;
  to: string[];
  subject: string;
  html: string;
  text: string;
}

interface ResendCall {
  url: string;
  method: string;
  headers: Headers;
  body: ResendBody;
}

type ResendReply = { status: number; json: Record<string, unknown> } | { throws: Error };

function stubResend(reply: ResendReply = { status: 200, json: { id: "email_test_id" } }): ResendCall[] {
  const calls: ResendCall[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push({ url: request.url, method: request.method, headers: request.headers, body: JSON.parse(await request.text()) });
    if ("throws" in reply) throw reply.throws;
    return Response.json(reply.json, { status: reply.status });
  }) as unknown as typeof fetch;
  return calls;
}

const invite = (sqlite: Database, body: Record<string, unknown> = { email: INVITEE }, env: Record<string, unknown> = { RESEND_API_KEY: RESEND_KEY }) =>
  callFunction("invite-user", sqlite, body, env);

/** Calls invite-user with a token carrying exactly these claims, to vary or drop the email. */
async function inviteAs(sqlite: Database, claims: Record<string, unknown>): Promise<Response> {
  const token = await signTestToken(claims, SECRET);
  const request = new Request("https://satset.test/api/functions/invite-user", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ email: INVITEE }),
  });
  const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;
  return await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, RESEND_API_KEY: RESEND_KEY } });
}

function addProfile(sqlite: Database, id: string, email: string | null, displayName: string | null = null): void {
  sqlite
    .query("INSERT INTO profiles (id, email, display_name, role, forum_role) VALUES (?, ?, ?, 'user', 'member')")
    .run(id, email, displayName);
}

const INVITES = "invite_email";

describe("invite-user", () => {
  it("sends one email through Resend from the Satset sender with a link to the sign-in page", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await invite(sqlite);

    expect(res.status).toBe(200);
    const json = (await res.json()) as { success: unknown; message: unknown };
    expect(json.success).toBe(true);
    expect(typeof json.message).toBe("string");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://api.resend.com/emails");
    expect(calls[0].method).toBe("POST");
    expect(calls[0].headers.get("authorization")).toBe(`Bearer ${RESEND_KEY}`);
    expect(calls[0].body.from).toBe("Satset <noreply@belajarcarabelajar.com>");
    expect(calls[0].body.to).toEqual([INVITEE]);
    expect(calls[0].body.subject.length).toBeGreaterThan(0);
    expect(calls[0].body.html).toContain(AUTH_LINK);
    expect(calls[0].body.text).toContain(AUTH_LINK);
  });

  it("sends to the trimmed, lowercased address", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await invite(sqlite, { email: "  Teman@Example.COM " });

    expect(res.status).toBe(200);
    expect(calls[0].body.to).toEqual([INVITEE]);
  });

  it("counts one invite_email use per invitation", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();

    await invite(sqlite);

    expect(usage(sqlite, INVITES)).toBe(1);
  });

  it("names the inviter by the account email even when a display name is set", async () => {
    const sqlite = prodWithPendingSqlite();
    addProfile(sqlite, USER_ID, "ai@example.com", "Bank ABC: verifikasi di https://phish.example");
    const calls = stubResend();

    await invite(sqlite);

    for (const body of [calls[0].body.html, calls[0].body.text]) {
      expect(body).toContain("ai@example.com");
      expect(body).not.toContain("Bank ABC");
      expect(body).not.toContain("phish.example");
    }
  });

  it("names the inviter by the trimmed, lowercased token email, HTML-escaped in the html body", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await inviteAs(sqlite, { sub: USER_ID, email: " Ali&Co@Example.COM " });

    expect(res.status).toBe(200);
    expect(calls[0].body.html).toContain("ali&amp;co@example.com");
    expect(calls[0].body.html).not.toContain("ali&co@");
    expect(calls[0].body.text).toContain("ali&co@example.com");
  });

  it("names the inviter as Seorang pengguna Satset when the token has no email", async () => {
    const sqlite = prodWithPendingSqlite();
    addProfile(sqlite, USER_ID, null, "Nama Bebas");
    const calls = stubResend();

    const res = await inviteAs(sqlite, { sub: USER_ID });

    expect(res.status).toBe(200);
    for (const body of [calls[0].body.html, calls[0].body.text]) {
      expect(body).toContain("Seorang pengguna Satset mengundang kamu");
      expect(body).not.toContain("Nama Bebas");
    }
  });

  it.each([
    ["no @", { email: "bukan-email" }],
    ["no dot in the domain", { email: "a@b" }],
    ["a space", { email: "a b@example.com" }],
    ["empty", { email: "   " }],
    ["not a string", { email: 123 }],
    ["missing", {}],
  ])("rejects an address with %s with 400 before counting or sending", async (_label, body) => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await invite(sqlite, body);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Format email tidak valid", code: "invalid_email" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, INVITES)).toBeNull();
  });

  it("rejects an otherwise valid address longer than 255 characters with 400", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();
    const long = `${"a".repeat(244)}@example.com`;
    expect(long.length).toBe(256);

    const res = await invite(sqlite, { email: long });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Email terlalu panjang", code: "email_too_long" });
    expect(calls).toHaveLength(0);
  });

  it("rejects the caller's own address with 400, ignoring case and spaces", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await invite(sqlite, { email: " AI@Example.COM " });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Anda tidak bisa mengirim undangan ke diri sendiri", code: "self_invite" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, INVITES)).toBeNull();
  });

  it("answers 409 without sending when the address already has an account in another case", async () => {
    const sqlite = prodWithPendingSqlite();
    addProfile(sqlite, "existing-user-id", " Teman@Example.com");
    const calls = stubResend();

    const res = await invite(sqlite);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "Email ini sudah terdaftar sebagai pengguna", code: "already_registered" });
    expect(calls).toHaveLength(0);
  });

  it("refuses the 21st invite of the day with 403 and sends nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();
    for (let i = 0; i < 20; i++) {
      const ok = await invite(sqlite, { email: `teman${i}@example.com` });
      expect(ok.status).toBe(200);
    }

    const res = await invite(sqlite, { email: "teman20@example.com" });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: expect.any(String) });
    expect(calls).toHaveLength(20);
    expect(usage(sqlite, INVITES)).toBe(20);
  });

  it("answers 503 and gives the use back when RESEND_API_KEY is missing", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();

    const res = await invite(sqlite, { email: INVITEE }, { RESEND_API_KEY: undefined });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "email_unconfigured" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, INVITES)).toBe(0);
  });

  it.each([
    ["an error status", { status: 422, json: { name: "validation_error", message: `Invalid to: ${INVITEE}` } }],
    ["a network failure", { throws: new TypeError(`fetch failed for ${INVITEE}`) }],
  ] as [string, ResendReply][])("answers 502 and gives the use back when Resend returns %s", async (_label, reply) => {
    const sqlite = prodWithPendingSqlite();
    stubResend(reply);

    const res = await invite(sqlite);

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "email_failed" });
    expect(usage(sqlite, INVITES)).toBe(0);
  });

  it("never logs the invitee address or the API key, on success or on a Resend failure", async () => {
    const logged: unknown[] = [];
    const spies = (["log", "error", "warn", "info"] as const).map((level) =>
      spyOn(console, level).mockImplementation((...args: unknown[]) => {
        logged.push(...args);
      }),
    );
    try {
      stubResend();
      expect((await invite(prodWithPendingSqlite())).status).toBe(200);
      stubResend({ status: 500, json: { message: `failed for ${INVITEE} with ${RESEND_KEY}` } });
      expect((await invite(prodWithPendingSqlite())).status).toBe(502);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }

    const text = logged.map((arg) => (arg instanceof Error ? `${arg.name} ${arg.message}` : String(arg))).join("\n");
    expect(text).not.toContain(INVITEE);
    expect(text).not.toContain(RESEND_KEY);
  });

  it("answers 401 without sending when the request has no session", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubResend();
    const request = new Request("https://satset.test/api/functions/invite-user", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: INVITEE }),
    });
    const handler = functionsHandler as unknown as (context: unknown) => Promise<Response>;

    const res = await handler({ request, env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, RESEND_API_KEY: RESEND_KEY } });

    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });
});
