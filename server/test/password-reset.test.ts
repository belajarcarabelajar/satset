import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { createVerificationToken } from "../auth/emailVerification";
import { getUser, signToken } from "../auth/jwt";
import { createLinkToken } from "../auth/linkToken";
import { hashPassword } from "../auth/password";
import { RESEND_EMAILS_URL } from "../email/resend";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const SECRET = "password-reset-test-secret";
const RESEND_KEY = "test-resend-key";
const TURNSTILE_SECRET = "test-turnstile-secret";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const GOOD_CAPTCHA = "captcha-ok";
const USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const UNVERIFIED_ID = "00000000-0000-4000-8000-000000000002";
const GOOGLE_ID = "00000000-0000-4000-8000-000000000003";
const EMAIL = "pemilik@example.com";
const UNVERIFIED_EMAIL = "belum@example.com";
const GOOGLE_EMAIL = "google@example.com";
const PASSWORD = "rahasia-123";
const NEW_PASSWORD = "rahasia-baru-456";
const RESET_LINK = "https://satset.belajarcarabelajar.com/auth/reset?token=pr1.";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface SentMail {
  to: string[];
  subject: string;
  text: string;
}

interface Stubs {
  sent: SentMail[];
  captchaChecks: number;
}

// Resend and Turnstile are the only network calls the routes make; anything else fails the test.
function stubNetwork(): Stubs {
  const stubs: Stubs = { sent: [], captchaChecks: 0 };
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === TURNSTILE_URL) {
      stubs.captchaChecks++;
      const form = new URLSearchParams(String(init?.body));
      return Response.json({ success: form.get("response") === GOOD_CAPTCHA });
    }
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    stubs.sent.push(JSON.parse(String(init?.body)) as SentMail);
    return Response.json({ id: `mail-${stubs.sent.length}` });
  }) as unknown as typeof fetch;
  return stubs;
}

async function seed(sqlite: Database, id: string, email: string, password: string | null = PASSWORD, verified = 1): Promise<void> {
  const hash = password === null ? null : await hashPassword(password, email);
  sqlite
    .query(
      "INSERT INTO profiles (id, email, password_hash, display_name, role, forum_role, blog_role, created_at, updated_at, email_verified) VALUES (?, ?, ?, 'Pemilik', 'user', 'member', 'reader', '2026-12-01', '2026-12-01', ?)",
    )
    .run(id, email, hash, verified);
}

function env(sqlite: Database, extra: Record<string, unknown> = { RESEND_API_KEY: RESEND_KEY }) {
  return { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...extra };
}

async function post(
  sqlite: Database,
  route: string,
  body: unknown,
  token: string | null = null,
  extra?: Record<string, unknown>,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const request = new Request(`https://satset.test/api/auth/${route}`, { method: "POST", headers, body: JSON.stringify(body) });
  return await onRequest({ request, env: env(sqlite, extra), waitUntil } as unknown as Parameters<typeof onRequest>[0]);
}

// Signed 10 s in the past, so a revoke at "now" must reject it.
const oldToken = (id = USER_ID, email = EMAIL) => signToken({ sub: id, email }, SECRET, Date.now() - 10_000);

async function sessionUser(sqlite: Database, token: string) {
  const request = new Request("https://satset.test/api/db", { headers: { Authorization: `Bearer ${token}` } });
  return await getUser(request, env(sqlite));
}

async function codeOf(res: Response): Promise<string | undefined> {
  return ((await res.json()) as { code?: string }).code;
}

function linkToken(mail: SentMail): string {
  const token = /\?token=([A-Za-z0-9._-]+)/.exec(mail.text)?.[1];
  expect(token).toBeDefined();
  return token as string;
}

function passwordHash(sqlite: Database, id = USER_ID): string | null {
  return (sqlite.query("SELECT password_hash FROM profiles WHERE id = ?").get(id) as { password_hash: string | null }).password_hash;
}

const login = (sqlite: Database, email: string, password: string) => post(sqlite, "login", { email, password });
const requestReset = (sqlite: Database, email: string, extra?: Record<string, unknown>) =>
  post(sqlite, "request-password-reset", { email }, null, extra);

async function mailedLink(sqlite: Database): Promise<string> {
  const { sent } = stubNetwork();
  expect((await requestReset(sqlite, EMAIL)).status).toBe(200);
  expect(sent).toHaveLength(1);
  return linkToken(sent[0]);
}

describe("POST /api/auth/request-password-reset", () => {
  it("answers 200 { ok: true } for unknown, unverified, Google-only and eligible addresses and mails a pr1 link only to the eligible one", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    await seed(sqlite, UNVERIFIED_ID, UNVERIFIED_EMAIL, PASSWORD, 0);
    await seed(sqlite, GOOGLE_ID, GOOGLE_EMAIL, null);
    const { sent } = stubNetwork();

    const bodies: string[] = [];
    for (const email of ["tidak-ada@example.com", UNVERIFIED_EMAIL, GOOGLE_EMAIL, " Pemilik@Example.COM "]) {
      const res = await requestReset(sqlite, email);
      expect(res.status).toBe(200);
      bodies.push(await res.text());
    }

    expect(bodies.map((b) => JSON.parse(b))).toEqual(Array(4).fill({ ok: true }));
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
    expect(sent[0].text).toContain(RESET_LINK);
  });

  it("answers 400 Missing email without an email and no Bearer", async () => {
    const sqlite = prodWithPendingSqlite();
    const { sent } = stubNetwork();

    for (const body of [{}, { email: "" }, null]) {
      const res = await post(sqlite, "request-password-reset", body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Missing email" });
    }
    expect(sent).toHaveLength(0);
  });

  it("requires a passing captcha when a Turnstile secret is set and no Bearer is sent", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const stubs = stubNetwork();
    const extra = { RESEND_API_KEY: RESEND_KEY, TURNSTILE_SECRET_KEY: TURNSTILE_SECRET };

    for (const captchaToken of [undefined, "captcha-salah"]) {
      const res = await post(sqlite, "request-password-reset", { email: EMAIL, captchaToken }, null, extra);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Captcha verification failed" });
    }
    expect(stubs.sent).toHaveLength(0);

    const ok = await post(sqlite, "request-password-reset", { email: EMAIL, captchaToken: GOOD_CAPTCHA }, null, extra);
    expect(ok.status).toBe(200);
    expect(stubs.sent).toHaveLength(1);
    expect(stubs.sent[0].to).toEqual([EMAIL]);
  });

  it("with a valid Bearer skips the captcha and mails the caller's own address, not the body email", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    await seed(sqlite, UNVERIFIED_ID, "lain@example.com");
    const stubs = stubNetwork();
    const extra = { RESEND_API_KEY: RESEND_KEY, TURNSTILE_SECRET_KEY: TURNSTILE_SECRET };

    const res = await post(sqlite, "request-password-reset", { email: "lain@example.com" }, await oldToken(), extra);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(stubs.captchaChecks).toBe(0);
    expect(stubs.sent).toHaveLength(1);
    expect(stubs.sent[0].to).toEqual([EMAIL]);
    expect(stubs.sent[0].text).toContain(RESET_LINK);
  });

  it("answers 503 email_unavailable without a Resend key", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);

    const res = await requestReset(sqlite, EMAIL, {});

    expect(res.status).toBe(503);
    expect(await codeOf(res)).toBe("email_unavailable");
  });

  it("sends no second mail within 60 s and still answers 200", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { sent } = stubNetwork();
    expect((await requestReset(sqlite, EMAIL)).status).toBe(200);

    const second = await requestReset(sqlite, EMAIL);

    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(1);
  });

  it("hands the lookup and send to waitUntil when the runtime gives one", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { sent } = stubNetwork();
    const pending: Promise<unknown>[] = [];

    const res = await post(sqlite, "request-password-reset", { email: EMAIL }, null, undefined, (p) => pending.push(p));

    expect(res.status).toBe(200);
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
  });
});

describe("POST /api/auth/reset-password", () => {
  it("sets the new password, revokes older tokens and answers { reset: true }", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const old = await oldToken();
    const token = await mailedLink(sqlite);

    const res = await post(sqlite, "reset-password", { token, password: NEW_PASSWORD });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ reset: true });
    expect(await sessionUser(sqlite, old)).toBeNull();
    expect((await login(sqlite, EMAIL, NEW_PASSWORD)).status).toBe(200);
    expect((await login(sqlite, EMAIL, PASSWORD)).status).toBe(400);
  });

  it("refuses the same link a second time", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const token = await mailedLink(sqlite);
    expect((await post(sqlite, "reset-password", { token, password: NEW_PASSWORD })).status).toBe(200);
    const after = passwordHash(sqlite);

    const res = await post(sqlite, "reset-password", { token, password: "third-password-here" });

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("invalid_token");
    expect(passwordHash(sqlite)).toBe(after);
  });

  it("refuses an expired link", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const before = passwordHash(sqlite);
    const issuedAt = Date.now() - 61 * 60 * 1000;
    const token = await createLinkToken("password-reset", { sub: USER_ID }, before as string, SECRET, issuedAt);

    const res = await post(sqlite, "reset-password", { token, password: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("invalid_token");
    expect(passwordHash(sqlite)).toBe(before);
  });

  it("refuses ec1 and ev1 tokens and garbage", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const before = passwordHash(sqlite) as string;
    const ec1 = await createLinkToken("email-change", { sub: USER_ID, email: "baru@example.com" }, before, SECRET);
    const ev1 = await createVerificationToken({ sub: USER_ID, email: EMAIL }, SECRET);

    for (const token of [ec1, ev1, "", "pr1.abc", undefined]) {
      const res = await post(sqlite, "reset-password", { token, password: NEW_PASSWORD });
      expect(res.status).toBe(400);
      expect(await codeOf(res)).toBe("invalid_token");
    }
    expect(passwordHash(sqlite)).toBe(before);
  });

  it("refuses a password shorter than 8 characters and keeps the hash", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const before = passwordHash(sqlite);
    const token = await mailedLink(sqlite);

    const res = await post(sqlite, "reset-password", { token, password: "pendek7" });

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("weak_password");
    expect(passwordHash(sqlite)).toBe(before);
  });
});
