import { afterEach, describe, expect, it } from "bun:test";
import { onRequest as authHandler } from "../../functions/api/auth/[[path]]";
import { onRequest as functionsHandler } from "../../functions/api/functions/[[path]]";
import { onRequest as notesHandler } from "../../functions/api/notes";
import { onRequest as inboxHandler } from "../../functions/api/agent/inbox";
import { hashToken } from "../../apps/web/src/utils/apiKeyUtils";
import type { DbPort, DbStatement } from "../db/port";
import { d1FromSqlite, prodWithPendingDb, prodWithPendingSqlite } from "./d1Sqlite";
import { signTestToken } from "./token";

const SECRET = "test";
const USER_ID = "user-a-id";
const EMAIL = "daftar@example.com";
const D1_TEXT = "D1_ERROR: database is locked: SQLITE_BUSY";
const RAW_MARKERS = ["D1_ERROR", "SQLITE", "UNIQUE constraint", "NOT NULL constraint", "database is locked", "JSON Parse"];

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
const STATE = "state-1234";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

type Handler = (context: unknown) => Promise<Response>;

async function call(handler: unknown, request: Request, env: Record<string, unknown>): Promise<Response> {
  return await (handler as Handler)({ request, env });
}

function rejecting(message: string): DbStatement {
  const fail = async (): Promise<never> => {
    throw new Error(message);
  };
  const statement: DbStatement = { bind: () => statement, all: fail, first: fail, run: fail };
  return statement;
}

function empty(): DbStatement {
  const statement: DbStatement = {
    bind: () => statement,
    all: async <T>() => ({ results: [] as T[] }),
    first: async () => null,
    run: async () => ({ meta: { changes: 0 } }),
  };
  return statement;
}

/** Replaces every statement whose SQL contains `needle`; other statements reach the real database. */
function intercept(db: DbPort, needle: string, replacement: () => DbStatement): DbPort {
  return { prepare: (sql: string) => (sql.includes(needle) ? replacement() : db.prepare(sql)) };
}

async function expectGenericError(res: Response, status: number): Promise<void> {
  expect(res.status).toBe(status);
  const text = await res.text();
  for (const marker of RAW_MARKERS) expect(text).not.toContain(marker);
  expect(JSON.parse(text)).toEqual({ error: expect.any(String), code: "internal" });
}

function jsonPost(path: string, body: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://satset.test${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body,
  });
}

async function bearer(): Promise<Record<string, string>> {
  return { Authorization: `Bearer ${await signTestToken({ sub: USER_ID, email: EMAIL }, SECRET)}` };
}

function mockGoogle(userinfo: Record<string, unknown>): void {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === TOKEN_URL) return Response.json({ access_token: "google-access-token", token_type: "Bearer" });
    if (url === USERINFO_URL) return Response.json(userinfo);
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
}

function callbackRequest(): Request {
  return new Request(`https://satset.test/api/auth/oauth/callback?code=auth-code&state=${STATE}`, {
    headers: { Cookie: `oauth_state=${STATE}` },
  });
}

const googleEnv = (db: DbPort) => ({ DB: db, JWT_SECRET: SECRET, GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "y" });

describe("auth endpoints never return raw error text", () => {
  it("signup that loses the race to a duplicate email answers a generic error, not the D1 constraint text", async () => {
    const sqlite = prodWithPendingSqlite();
    sqlite
      .query("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')")
      .run("first-id", EMAIL);
    // Stands in for a concurrent signup: the existence check saw no row, then the insert hits a unique index.
    sqlite.run("CREATE UNIQUE INDEX test_profiles_email ON profiles(email)");
    const db = intercept(d1FromSqlite(sqlite), "SELECT id, email, email_verified FROM profiles", empty);

    const res = await call(authHandler, jsonPost("/api/auth/signup", JSON.stringify({ email: EMAIL, password: "rahasia-123" })), {
      DB: db,
      JWT_SECRET: SECRET,
      RESEND_API_KEY: "test-resend-key",
    });

    await expectGenericError(res, 500);
  });

  it("login answers a generic error when D1 fails", async () => {
    const db = intercept(prodWithPendingDb(), "FROM profiles", () => rejecting(D1_TEXT));

    const res = await call(authHandler, jsonPost("/api/auth/login", JSON.stringify({ email: EMAIL, password: "x" })), {
      DB: db,
      JWT_SECRET: SECRET,
    });

    await expectGenericError(res, 500);
  });

  it("the Google callback answers a generic error and clears the state cookie when D1 fails", async () => {
    mockGoogle({ sub: "g-1", email: EMAIL, email_verified: true, name: "Daftar" });
    const db = intercept(prodWithPendingDb(), "profiles", () => rejecting(D1_TEXT));

    const res = await call(authHandler, callbackRequest(), googleEnv(db));

    expect(res.headers.get("Set-Cookie") ?? "").toContain("Max-Age=0");
    await expectGenericError(res, 500);
  });

  it("the Google callback does not pass Google's token error body to the client", async () => {
    globalThis.fetch = (async () =>
      Response.json({ error: "invalid_grant", error_description: "Malformed auth code." }, { status: 400 })) as unknown as typeof fetch;

    const res = await call(authHandler, callbackRequest(), googleEnv(prodWithPendingDb()));
    const body = await res.text();

    expect(res.status).toBe(400);
    expect(res.headers.get("Set-Cookie") ?? "").toContain("Max-Age=0");
    expect(body).not.toContain("invalid_grant");
    expect(body).not.toContain("Malformed auth code");
  });

  it("escapes the session JSON so a display name cannot close the script element", async () => {
    const name = "</script><img src=x onerror=alert(1)>";
    mockGoogle({ sub: "g-2", email: "baru@example.com", email_verified: true, name });

    const res = await call(authHandler, callbackRequest(), googleEnv(prodWithPendingDb()));
    const html = await res.text();

    expect(res.status).toBe(200);
    expect(html.match(/<\/script/gi)?.length).toBe(1);
    expect(html).not.toContain("<img");
    const literal = /const session = (.*);\n/.exec(html)?.[1];
    expect(literal).toBeDefined();
    const session = JSON.parse(literal as string) as { user: { user_metadata: { display_name: string } } };
    expect(session.user.user_metadata.display_name).toBe(name);
  });
});

describe("notes endpoint never returns raw error text", () => {
  const cases: Array<[string, (headers: Record<string, string>) => Request]> = [
    ["GET", (headers) => new Request("https://satset.test/api/notes", { headers })],
    ["POST", (headers) => jsonPost("/api/notes", JSON.stringify({ id: "n-1", title: "Judul" }), headers)],
    [
      "PUT",
      (headers) =>
        new Request("https://satset.test/api/notes", {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ id: "n-1", title: "Judul" }),
        }),
    ],
    ["DELETE", (headers) => new Request("https://satset.test/api/notes?id=n-1", { method: "DELETE", headers })],
  ];

  for (const [method, build] of cases) {
    it(`${method} answers a generic error when D1 fails`, async () => {
      const db = intercept(prodWithPendingDb(), "notes", () => rejecting(D1_TEXT));

      const res = await call(notesHandler, build(await bearer()), { DB: db, JWT_SECRET: SECRET });

      await expectGenericError(res, 500);
    });
  }
});

describe("functions endpoint never returns raw error text", () => {
  it("generate-ai-content answers a generic error for a malformed JSON body", async () => {
    const res = await call(functionsHandler, jsonPost("/api/functions/generate-ai-content", "{not json", await bearer()), {
      DB: prodWithPendingDb(),
      JWT_SECRET: SECRET,
    });

    await expectGenericError(res, 500);
  });

  it("transcribe-audio answers a generic error when D1 fails", async () => {
    const db = intercept(prodWithPendingDb(), "FROM user_usage", () => rejecting(D1_TEXT));

    const form = new FormData();
    form.append("file", new Blob([new Uint8Array([1, 2, 3])], { type: "audio/webm" }), "recording.webm");
    const request = new Request("https://satset.test/api/functions/transcribe-audio", { method: "POST", headers: await bearer(), body: form });
    const res = await call(functionsHandler, request, {
      DB: db,
      JWT_SECRET: SECRET,
      AI: { run: async () => ({ text: "Halo" }) },
    });

    await expectGenericError(res, 500);
  });

  it("delete-account answers a generic error when D1 fails", async () => {
    const base = prodWithPendingDb();
    await base.prepare("INSERT INTO profiles (id, forum_role, role, email) VALUES (?, 'member', 'user', ?)").bind(USER_ID, EMAIL).run();
    const db = intercept(base, "DELETE FROM", () => rejecting(D1_TEXT));

    const body = JSON.stringify({ confirmEmail: EMAIL });
    const res = await call(functionsHandler, jsonPost("/api/functions/delete-account", body, await bearer()), {
      DB: db,
      JWT_SECRET: SECRET,
    });

    await expectGenericError(res, 500);
  });
});

describe("agent inbox endpoint keeps the {error, code} contract", () => {
  const TOKEN = "satset_sk_" + "ef".repeat(32);

  async function inboxCall(db: DbPort, auth = "Bearer " + TOKEN): Promise<Response> {
    const request = jsonPost("/api/agent/inbox", JSON.stringify({ envelope: "x", inbox_key_id: "ik1" }), { Authorization: auth });
    return await call(inboxHandler, request, { DB: db });
  }

  it("answers a generic error when D1 fails", async () => {
    const db = intercept(prodWithPendingDb(), "api_keys", () => rejecting(D1_TEXT));

    await expectGenericError(await inboxCall(db), 500);
  });

  it("answers a refusal as exactly {error, code} with no raw text", async () => {
    const sqlite = prodWithPendingSqlite();
    sqlite
      .query("INSERT INTO api_keys (id, user_id, name, created_at, revoked, token_hash, token_preview, expires_at) VALUES ('k', ?, 'k', '2026-01-01T00:00:00Z', 1, ?, 'efef', NULL)")
      .run(USER_ID, await hashToken(TOKEN));

    for (const [auth, code] of [
      ["Bearer nope", "invalid_key"],
      ["Bearer " + TOKEN, "key_revoked"],
    ]) {
      const res = await inboxCall(d1FromSqlite(sqlite), auth);
      const text = await res.text();
      for (const marker of RAW_MARKERS) expect(text).not.toContain(marker);
      expect(JSON.parse(text)).toEqual({ error: expect.any(String), code });
    }
  });
});
