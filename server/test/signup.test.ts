import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { onRequest } from "../../functions/api/auth/[[path]]";
import type { DbPort } from "../db/port";
import { RESEND_EMAILS_URL } from "../email/resend";
import { prodWithPendingDb as freshDb } from "./d1Sqlite";

// Signup mails a verification link; answer Resend without touching the network.
const realFetch = globalThis.fetch;
beforeEach(() => {
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    return Response.json({ id: "mail-1" });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

const EMAIL = "daftar@example.com";

interface ProfileRow {
  id: string;
  role: string | null;
  forum_role: string | null;
  blog_role: string | null;
  created_at: string | null;
  updated_at: string | null;
}

async function signup(db: DbPort, body: Record<string, unknown>): Promise<Response> {
  const request = new Request("https://satset.test/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const env = { DB: db, JWT_SECRET: "test", RESEND_API_KEY: "test-resend-key" };
  return await onRequest({ request, env } as unknown as Parameters<typeof onRequest>[0]);
}

async function profileOf(db: DbPort, email: string): Promise<ProfileRow | null> {
  return await db
    .prepare("SELECT id, role, forum_role, blog_role, created_at, updated_at FROM profiles WHERE email = ?")
    .bind(email)
    .first<ProfileRow>();
}

async function profileCount(db: DbPort, email: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM profiles WHERE email = ?").bind(email).first<{ n: number }>();
  return row?.n ?? 0;
}

describe("POST /api/auth/signup", () => {
  it("creates a profile with the default roles and returns no session until the email is verified", async () => {
    const db = freshDb();
    const before = Date.now();

    const res = await signup(db, { email: EMAIL, password: "rahasia-123", display_name: "Daftar" });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    const row = await profileOf(db, EMAIL);
    expect(row).not.toBeNull();
    expect(row?.role).toBe("user");
    expect(row?.forum_role).toBe("member");
    expect(row?.blog_role).toBe("reader");

    const created = Date.parse(row?.created_at ?? "");
    expect(created).toBeGreaterThanOrEqual(before - 1000);
    expect(created).toBeLessThanOrEqual(Date.now() + 1000);
    expect(row?.updated_at).toBe(row?.created_at as string);
  });

  it("ignores role fields sent in the request body", async () => {
    const db = freshDb();

    const res = await signup(db, {
      email: EMAIL,
      password: "rahasia-123",
      role: "admin",
      forum_role: "admin",
      blog_role: "admin",
    });

    expect(res.status).toBe(201);
    const row = await profileOf(db, EMAIL);
    expect(row?.role).toBe("user");
    expect(row?.forum_role).toBe("member");
    expect(row?.blog_role).toBe("reader");
  });

  it("answers an already registered email like a new one and creates no second profile", async () => {
    const db = freshDb();
    await db
      .prepare("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')")
      .bind("existing-id", EMAIL)
      .run();

    const res = await signup(db, { email: EMAIL, password: "rahasia-123" });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    expect(await profileCount(db, EMAIL)).toBe(1);
  });

  it("stores the email trimmed and in lower case and answers with that email", async () => {
    const db = freshDb();

    const res = await signup(db, { email: "  Daftar@Example.COM ", password: "rahasia-123" });

    expect(res.status).toBe(201);
    expect(((await res.json()) as { email: string }).email).toBe(EMAIL);
    expect(await profileOf(db, EMAIL)).not.toBeNull();
  });

  it("creates no profile for an email already registered with different letter case", async () => {
    const db = freshDb();
    await db
      .prepare("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')")
      .bind("existing-id", "DAFTAR@example.com")
      .run();

    const res = await signup(db, { email: EMAIL, password: "rahasia-123" });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    expect(await profileCount(db, EMAIL)).toBe(0);
  });
});

async function login(db: DbPort, body: Record<string, unknown>): Promise<Response> {
  const request = new Request("https://satset.test/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await onRequest({ request, env: { DB: db, JWT_SECRET: "test" } } as unknown as Parameters<typeof onRequest>[0]);
}

// Stands in for following the emailed link; email-verify.test.ts covers the link itself.
async function signupVerified(db: DbPort, body: Record<string, unknown>): Promise<void> {
  expect((await signup(db, body)).status).toBe(201);
  await db.prepare("UPDATE profiles SET email_verified = 1").run();
}

// The stored hash format: PBKDF2-SHA256, 100000 iterations, salt = the email as stored, base64.
async function legacyHash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

describe("POST /api/auth/login", () => {
  it("signs in with a different letter case than the one used at signup", async () => {
    const db = freshDb();
    await signupVerified(db, { email: "Daftar@Example.com", password: "rahasia-123" });

    const res = await login(db, { email: "DAFTAR@example.COM", password: "rahasia-123" });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { session: { user: { email: string } } };
    expect(json.session.user.email).toBe(EMAIL);
  });

  it("signs in to a legacy mixed-case profile whose hash was salted with that mixed-case email", async () => {
    const db = freshDb();
    const stored = "Lama@Example.com";
    await db
      .prepare(
        "INSERT INTO profiles (id, email, password_hash, forum_role, role, blog_role) VALUES (?, ?, ?, 'member', 'user', 'reader')",
      )
      .bind("legacy-id", stored, await legacyHash("rahasia-lama", stored))
      .run();

    const res = await login(db, { email: "lama@example.com", password: "rahasia-lama" });

    expect(res.status).toBe(200);
    const json = (await res.json()) as { session: { user: { id: string } } };
    expect(json.session.user.id).toBe("legacy-id");
  });

  it("still refuses a wrong password", async () => {
    const db = freshDb();
    await signupVerified(db, { email: EMAIL, password: "rahasia-123" });

    const res = await login(db, { email: EMAIL, password: "salah" });

    expect(res.status).toBe(400);
  });
});
