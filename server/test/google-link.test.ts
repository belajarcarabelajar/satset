import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { resolveGoogleUser } from "../auth/googleLink";
import { verifyToken } from "../auth/jwt";
import type { DbPort } from "../db/port";
import { d1FromSqlite, migratedSqlite, prodWithPendingSqlite as freshSqlite } from "./d1Sqlite";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://www.googleapis.com/oauth2/v3/userinfo";
const STATE = "state-1234";
const A_ID = "user-a-id";
const A_EMAIL = "a@example.com";
const NEW_EMAIL = "baru@example.com";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function seeded(): { sqlite: Database; db: DbPort } {
  const sqlite = freshSqlite();
  // forum_role and role are NOT NULL without a default in the production schema.
  sqlite
    .query("INSERT INTO profiles (id, email, display_name, forum_role, role) VALUES (?, ?, ?, 'member', 'user')")
    .run(A_ID, A_EMAIL, "User A");
  return { sqlite, db: d1FromSqlite(sqlite) };
}

function profileCount(sqlite: Database, email: string): number {
  return (sqlite.query("SELECT COUNT(*) AS n FROM profiles WHERE email = ?").get(email) as { n: number }).n;
}

function mockGoogle(userinfo: Record<string, unknown>): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push(url);
    if (url === TOKEN_URL) return Response.json({ access_token: "google-access-token", token_type: "Bearer" });
    if (url === USERINFO_URL) return Response.json(userinfo);
    throw new Error(`unexpected fetch ${url}`);
  }) as unknown as typeof fetch;
  return calls;
}

async function callback(db: DbPort): Promise<Response> {
  const request = new Request(`https://satset.test/api/auth/oauth/callback?code=auth-code&state=${STATE}`, {
    headers: { Cookie: `oauth_state=${STATE}` },
  });
  const env = { DB: db, JWT_SECRET: "test", GOOGLE_CLIENT_ID: "x", GOOGLE_CLIENT_SECRET: "y" };
  return await onRequest({ request, env } as unknown as Parameters<typeof onRequest>[0]);
}

function expectStateCleared(res: Response): void {
  const cookie = res.headers.get("Set-Cookie") ?? "";
  expect(cookie).toContain("oauth_state=;");
  expect(cookie).toContain("Max-Age=0");
}

describe("Google OAuth callback", () => {
  it("refuses to sign in to an existing account when Google says the email is unverified", async () => {
    const { db } = seeded();
    const calls = mockGoogle({ sub: "google-sub-x", email: A_EMAIL, email_verified: false, name: "Penyerang" });

    const res = await callback(db);
    const body = await res.text();

    expect(calls).toEqual([TOKEN_URL, USERINFO_URL]);
    expect(res.status).toBe(400);
    expectStateCleared(res);
    expect(body).not.toContain("access_token");
    expect(body).not.toContain(A_ID);
    expect(body).toContain("belum terverifikasi");
  });

  it("refuses to create an account for a new unverified email", async () => {
    const { sqlite, db } = seeded();
    const calls = mockGoogle({ sub: "google-sub-y", email: NEW_EMAIL, email_verified: false, name: "Baru" });

    const res = await callback(db);
    const body = await res.text();

    expect(calls).toEqual([TOKEN_URL, USERINFO_URL]);
    expect(res.status).toBe(400);
    expectStateCleared(res);
    expect(body).not.toContain("access_token");
    expect(profileCount(sqlite, NEW_EMAIL)).toBe(0);
  });

  it("signs in to the existing account when Google says the email is verified", async () => {
    const { sqlite, db } = seeded();
    mockGoogle({ sub: "google-sub-a", email: A_EMAIL, email_verified: true, name: "User A" });

    const res = await callback(db);
    const body = await res.text();

    expect(res.status).toBe(200);
    expectStateCleared(res);
    const token = /"access_token":"([^"]+)"/.exec(body)?.[1];
    expect(token).toBeDefined();
    expect(await verifyToken(token as string, "test")).toEqual({ sub: A_ID, email: A_EMAIL });
    expect(profileCount(sqlite, A_EMAIL)).toBe(1);
  });

  // Owner decision 2026-11-10: users who signed in with Google before the security update
  // and also set a password (often forgotten, with no reset flow) must not be locked out.
  it("signs in to a profile that also has a password and keeps that password", async () => {
    const { sqlite, db } = seededWithPassword();
    mockGoogle({ sub: "google-sub-owner", email: PW_EMAIL, email_verified: true, name: "Pemilik" });

    const res = await callback(db);
    const body = await res.text();

    expect(res.status).toBe(200);
    expectStateCleared(res);
    const token = /"access_token":"([^"]+)"/.exec(body)?.[1];
    expect(token).toBeDefined();
    expect((await verifyToken(token as string, "test"))?.sub).toBe(PW_ID);
    expect(passwordHashOf(sqlite, PW_ID)).toBe("hash");
    expect(profileCountAnyCase(sqlite, PW_EMAIL)).toBe(1);
  });
});

const PW_ID = "password-owner-id";
const PW_EMAIL = "owner@x.com";

// A profile made through the email signup, stored with different letter case.
function seededWithPassword(sqlite: Database = freshSqlite()): { sqlite: Database; db: DbPort } {
  sqlite
    .query(
      "INSERT INTO profiles (id, email, password_hash, encryption_salt, forum_role, role) VALUES (?, ?, 'hash', 'salt', 'member', 'user')",
    )
    .run(PW_ID, "Owner@X.com");
  return { sqlite, db: d1FromSqlite(sqlite) };
}

function profileCountAnyCase(sqlite: Database, email: string): number {
  return (sqlite.query("SELECT COUNT(*) AS n FROM profiles WHERE lower(email) = lower(?)").get(email) as { n: number }).n;
}

function passwordHashOf(sqlite: Database, id: string): string | null {
  return (sqlite.query("SELECT password_hash FROM profiles WHERE id = ?").get(id) as { password_hash: string | null })
    .password_hash;
}

const VICTIM_EMAIL = "victim@x.com";

describe("resolveGoogleUser email matching", () => {
  it("links a profile that has a password, whatever the letter case, and keeps the password", async () => {
    const { sqlite, db } = seededWithPassword();

    expect(await resolveGoogleUser(db, { sub: "g-7", email: PW_EMAIL, email_verified: true })).toEqual({
      userId: PW_ID,
    });
    expect(passwordHashOf(sqlite, PW_ID)).toBe("hash");
    expect(profileCountAnyCase(sqlite, PW_EMAIL)).toBe(1);
  });

  // Guard for the ordering the link query relies on: when a Google-made profile and a
  // password profile differ only in letter case, Google keeps landing on its own profile.
  // Such twins predate migration 0010, which refuses them, so the DB stops before it.
  it("prefers the passwordless profile when a password profile differs only in letter case", async () => {
    const { sqlite, db } = seededWithPassword(migratedSqlite("0010"));
    sqlite
      .query("INSERT INTO profiles (id, email, forum_role, role) VALUES (?, ?, 'member', 'user')")
      .run("google-twin-id", PW_EMAIL);

    expect(await resolveGoogleUser(db, { sub: "g-11", email: PW_EMAIL, email_verified: true })).toEqual({
      userId: "google-twin-id",
    });
  });

  it("finds the same passwordless profile for Victim@X.com and victim@x.com", async () => {
    const sqlite = freshSqlite();
    sqlite
      .query("INSERT INTO profiles (id, email, forum_role, role) VALUES (?, ?, 'member', 'user')")
      .run("google-owner-id", "Victim@X.com");
    const db = d1FromSqlite(sqlite);

    expect(await resolveGoogleUser(db, { sub: "g-8", email: "victim@x.com", email_verified: true })).toEqual({
      userId: "google-owner-id",
    });
    expect(await resolveGoogleUser(db, { sub: "g-8", email: "Victim@X.com", email_verified: true })).toEqual({
      userId: "google-owner-id",
    });
    expect(profileCountAnyCase(sqlite, VICTIM_EMAIL)).toBe(1);
  });

  // Production has 7 profiles whose password_hash is '' (no password set); they must keep
  // signing in with Google.
  it("links a profile whose password_hash is an empty string", async () => {
    const sqlite = freshSqlite();
    sqlite
      .query("INSERT INTO profiles (id, email, password_hash, forum_role, role) VALUES (?, ?, '', 'member', 'user')")
      .run("empty-pw-id", VICTIM_EMAIL);
    const db = d1FromSqlite(sqlite);

    expect(await resolveGoogleUser(db, { sub: "g-10", email: VICTIM_EMAIL, email_verified: true })).toEqual({
      userId: "empty-pw-id",
    });
    expect(profileCountAnyCase(sqlite, VICTIM_EMAIL)).toBe(1);
  });

  it("stores a new Google email in lower case", async () => {
    const sqlite = freshSqlite();
    const db = d1FromSqlite(sqlite);

    const result = await resolveGoogleUser(db, { sub: "g-9", email: " Baru@Example.COM ", email_verified: true });

    const row = sqlite.query("SELECT id, email FROM profiles").get() as { id: string; email: string };
    expect(result).toEqual({ userId: row.id });
    expect(row.email).toBe("baru@example.com");
  });
});

describe("resolveGoogleUser", () => {
  it("returns email_unverified for an existing email that Google has not verified", async () => {
    const { db } = seeded();
    expect(await resolveGoogleUser(db, { sub: "g-1", email: A_EMAIL, email_verified: false })).toEqual({
      error: "email_unverified",
    });
  });

  it("returns email_unverified for a new unverified email and creates no profile", async () => {
    const { sqlite, db } = seeded();
    expect(await resolveGoogleUser(db, { sub: "g-2", email: NEW_EMAIL, email_verified: false, name: "Baru" })).toEqual({
      error: "email_unverified",
    });
    expect(profileCount(sqlite, NEW_EMAIL)).toBe(0);
  });

  it("returns the existing user id for a verified email", async () => {
    const { db } = seeded();
    expect(await resolveGoogleUser(db, { sub: "g-3", email: A_EMAIL, email_verified: true })).toEqual({ userId: A_ID });
  });

  it("creates a profile with the default roles for a new verified email", async () => {
    const { sqlite, db } = seeded();
    const before = Date.now();

    const result = resolveGoogleUser(db, { sub: "g-4", email: NEW_EMAIL, email_verified: true, name: "Baru" });

    await expect(result).resolves.toEqual({ userId: expect.any(String) });
    const row = sqlite
      .query("SELECT id, role, forum_role, blog_role, created_at, updated_at FROM profiles WHERE email = ?")
      .get(NEW_EMAIL) as {
      id: string;
      role: string;
      forum_role: string;
      blog_role: string;
      created_at: string | null;
      updated_at: string | null;
    };
    expect(await result).toEqual({ userId: row.id });
    expect(row.role).toBe("user");
    expect(row.forum_role).toBe("member");
    expect(row.blog_role).toBe("reader");
    const created = Date.parse(row.created_at ?? "");
    expect(created).toBeGreaterThanOrEqual(before - 1000);
    expect(created).toBeLessThanOrEqual(Date.now() + 1000);
    expect(row.updated_at).toBe(row.created_at);
  });

  it('accepts email_verified as the string "true"', async () => {
    const { db } = seeded();
    await expect(resolveGoogleUser(db, { sub: "g-5", email: A_EMAIL, email_verified: "true" })).resolves.toEqual({
      userId: A_ID,
    });
  });

  it('treats email_verified "false" as unverified', async () => {
    const { db } = seeded();
    await expect(resolveGoogleUser(db, { sub: "g-6", email: A_EMAIL, email_verified: "false" })).resolves.toEqual({
      error: "email_unverified",
    });
  });
});
