import { afterEach, beforeEach, describe, expect, it, setSystemTime, spyOn } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { signToken } from "../auth/jwt";
import { createLinkToken } from "../auth/linkToken";
import { hashPassword } from "../auth/password";
import { RESEND_EMAILS_URL } from "../email/resend";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const SECRET = "auth-rate-routes-secret";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const EMAIL = "pemilik@example.com";
const NEW_EMAIL = "baru@example.com";
const PASSWORD = "rahasia-123";
const WRONG = "salah-sekali";
const IP = "203.0.113.7";
// A multiple of 15 minutes plus 100.5 s, so every limited answer here says Retry-After 800.
const NOW = 1_800_000_000_000 + 100_500;

let captchaCalls = 0;
const realFetch = globalThis.fetch;
beforeEach(() => {
  setSystemTime(new Date(NOW));
  captchaCalls = 0;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url === RESEND_EMAILS_URL) return Response.json({ id: "mail-1" });
    if (url === TURNSTILE_URL) {
      captchaCalls += 1;
      return Response.json({ success: true });
    }
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  setSystemTime();
});

async function seed(sqlite: Database): Promise<void> {
  sqlite
    .query(
      "INSERT INTO profiles (id, email, password_hash, display_name, role, forum_role, blog_role, created_at, updated_at, email_verified) VALUES (?, ?, ?, 'Pemilik', 'user', 'member', 'reader', '2026-12-01', '2026-12-01', 1)",
    )
    .run(USER_ID, EMAIL, await hashPassword(PASSWORD, EMAIL));
}

interface Options {
  ip?: string;
  token?: string;
  env?: Record<string, unknown>;
}

async function post(sqlite: Database, route: string, body: Record<string, unknown>, options: Options = {}): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (options.ip) headers["CF-Connecting-IP"] = options.ip;
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const request = new Request(`https://satset.test/api/auth/${route}`, { method: "POST", headers, body: JSON.stringify(body) });
  const env = { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, RESEND_API_KEY: "test-resend-key", ...options.env };
  return await onRequest({ request, env } as unknown as Parameters<typeof onRequest>[0]);
}

async function expectRateLimited(res: Response): Promise<void> {
  expect(res.status).toBe(429);
  expect(res.headers.get("Retry-After")).toBe("800");
  expect(await res.json()).toEqual({ error: "Too many attempts. Try again later.", code: "rate_limited", retry_after: 800 });
}

const login = (sqlite: Database, email: string, options?: Options) => post(sqlite, "login", { email, password: WRONG }, options);

describe("login rate limit", () => {
  it("answers the 11th attempt for one email in a window with 429 rate_limited", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite);
    for (let i = 0; i < 10; i++) expect((await login(sqlite, EMAIL)).status).toBe(400);

    // The email is normalized, so a case or space variant is the same bucket.
    await expectRateLimited(await login(sqlite, " Pemilik@Example.COM "));
  });

  it("answers a limited registered and unregistered email byte for byte the same", async () => {
    const registered = prodWithPendingSqlite();
    await seed(registered);
    const unregistered = prodWithPendingSqlite();
    for (let i = 0; i < 10; i++) {
      await login(registered, EMAIL);
      await login(unregistered, EMAIL);
    }

    const known = await login(registered, EMAIL);
    const unknown = await login(unregistered, EMAIL);

    expect(known.status).toBe(429);
    expect(unknown.status).toBe(known.status);
    expect([...unknown.headers.entries()]).toEqual([...known.headers.entries()]);
    expect(await unknown.text()).toBe(await known.text());
  });

  it("answers the 31st attempt from one IP across different emails with 429", async () => {
    const sqlite = prodWithPendingSqlite();
    for (let i = 0; i < 30; i++) expect((await login(sqlite, `orang${i}@example.com`, { ip: IP })).status).toBe(400);

    await expectRateLimited(await login(sqlite, "orang-baru@example.com", { ip: IP }));
  });

  it("does not count by IP without a CF-Connecting-IP header", async () => {
    const sqlite = prodWithPendingSqlite();
    for (let i = 0; i < 31; i++) expect((await login(sqlite, `orang${i}@example.com`)).status).toBe(400);
  });

  it("once limited, neither calls the captcha check nor derives a password hash", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite);
    const options = { env: { TURNSTILE_SECRET_KEY: "turnstile-test-secret" } };
    const attempt = () => post(sqlite, "login", { email: EMAIL, password: WRONG, captchaToken: "asli" }, options);
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(400);
    expect(captchaCalls).toBe(10);

    captchaCalls = 0;
    const derive = spyOn(crypto.subtle, "deriveBits");
    try {
      await expectRateLimited(await attempt());
      expect(captchaCalls).toBe(0);
      expect(derive).toHaveBeenCalledTimes(0);
    } finally {
      derive.mockRestore();
    }
  });
});

describe("signup rate limit", () => {
  it("answers the 11th signup from one IP with 429 and creates no profile for it", async () => {
    const sqlite = prodWithPendingSqlite();
    for (let i = 0; i < 10; i++) {
      expect((await post(sqlite, "signup", { email: `daftar${i}@example.com`, password: PASSWORD }, { ip: IP })).status).toBe(201);
    }

    await expectRateLimited(await post(sqlite, "signup", { email: "daftar-baru@example.com", password: PASSWORD }, { ip: IP }));
    expect(sqlite.query("SELECT id FROM profiles WHERE email = ?").get("daftar-baru@example.com")).toBeNull();
  });
});

describe("account rate limit", () => {
  it("answers the 11th update-user attempt with 429 after ten wrong current passwords", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite);
    const token = await signToken({ sub: USER_ID, email: EMAIL }, SECRET);
    const attempt = () => post(sqlite, "update-user", { password: "rahasia-baru-456", currentPassword: WRONG }, { token });
    for (let i = 0; i < 10; i++) {
      const res = await attempt();
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code?: string }).code).toBe("wrong_password");
    }

    const derive = spyOn(crypto.subtle, "deriveBits");
    try {
      await expectRateLimited(await attempt());
      expect(derive).toHaveBeenCalledTimes(0);
    } finally {
      derive.mockRestore();
    }
  });

  it("answers the 11th confirm-email-change attempt with 429", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite);
    const row = sqlite.query("SELECT email, password_hash FROM profiles WHERE id = ?").get(USER_ID) as { email: string; password_hash: string };
    const token = await createLinkToken("email-change", { sub: USER_ID, email: NEW_EMAIL }, `${row.email}.${row.password_hash}`, SECRET);
    for (let i = 0; i < 10; i++) {
      const res = await post(sqlite, "confirm-email-change", { token, password: WRONG });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code?: string }).code).toBe("wrong_password");
    }

    // The right password does not get through either once the profile is limited.
    await expectRateLimited(await post(sqlite, "confirm-email-change", { token, password: PASSWORD }));
    expect((sqlite.query("SELECT email FROM profiles WHERE id = ?").get(USER_ID) as { email: string }).email).toBe(EMAIL);
  });
});
