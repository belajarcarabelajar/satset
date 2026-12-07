import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { resolveGoogleUser } from "../auth/googleLink";
import { createLinkToken } from "../auth/linkToken";
import { hashPassword } from "../auth/password";
import type { DbPort, DbStatement } from "../db/port";
import { RESEND_EMAILS_URL } from "../email/resend";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const SECRET = "email-unique-test-secret";
const OWNER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const OTHER_ID = "00000000-0000-4000-8000-000000000002";
const EMAIL = "pemilik@example.com";
const NEW_EMAIL = "baru@example.com";
const OWNER_PASSWORD = "pemilik-asli-456";
const SIGNUP_PASSWORD = "pendaftar-baru-123";
const LOOKUP = "FROM profiles WHERE lower(trim(email)) = ?";

interface SentMail {
  to: string[];
  subject: string;
  text: string;
}

let sent: SentMail[] = [];
const realFetch = globalThis.fetch;
beforeEach(() => {
  sent = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    sent.push(JSON.parse(String(init?.body)) as SentMail);
    return Response.json({ id: `mail-${sent.length}` });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function seed(sqlite: Database, id: string, email: string, verified: 0 | 1, password: string | null = OWNER_PASSWORD) {
  const hash = password === null ? null : await hashPassword(password, email);
  sqlite
    .query(
      "INSERT INTO profiles (id, email, password_hash, role, forum_role, blog_role, created_at, updated_at, email_verified, verification_sent_at) VALUES (?, ?, ?, 'user', 'member', 'reader', '2026-12-01', '2026-12-01', ?, '2000-01-01T00:00:00.000Z')",
    )
    .run(id, email, hash, verified);
}

function countAnyCase(sqlite: Database, email: string): number {
  return (sqlite.query("SELECT COUNT(*) AS n FROM profiles WHERE lower(trim(email)) = ?").get(email) as { n: number }).n;
}

function hashOf(sqlite: Database, id: string): string | null {
  return (sqlite.query("SELECT password_hash FROM profiles WHERE id = ?").get(id) as { password_hash: string | null }).password_hash;
}

function wrapStatement(statement: DbStatement, hooks: { first?: (inner: DbStatement) => Promise<unknown>; run?: (inner: DbStatement) => Promise<{ meta: { changes: number } }> }): DbStatement {
  return {
    bind: (...values: unknown[]) => wrapStatement(statement.bind(...values), hooks),
    all: <T = Record<string, unknown>>() => statement.all<T>(),
    first: <T = Record<string, unknown>>() => (hooks.first ? (hooks.first(statement) as Promise<T | null>) : statement.first<T>()),
    run: () => (hooks.run ? hooks.run(statement) : statement.run()),
  };
}

// The first lookup by email sees no row, as when a concurrent request inserts the twin between
// this request's read and its write.
function lostRace(sqlite: Database): { db: DbPort; misses: () => number } {
  const inner = d1FromSqlite(sqlite);
  let missed = 0;
  const db: DbPort = {
    prepare: (sql: string) => {
      const statement = inner.prepare(sql);
      if (!sql.includes(LOOKUP)) return statement;
      return wrapStatement(statement, {
        first: async (stmt) => {
          if (missed === 0) {
            missed += 1;
            return null;
          }
          return await stmt.first();
        },
      });
    },
  };
  return { db, misses: () => missed };
}

async function signup(db: DbPort): Promise<{ status: number; body: unknown }> {
  const request = new Request("https://satset.test/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: SIGNUP_PASSWORD }),
  });
  const res = await onRequest({
    request,
    env: { DB: db, JWT_SECRET: SECRET, RESEND_API_KEY: "test-resend-key" },
  } as unknown as Parameters<typeof onRequest>[0]);
  return { status: res.status, body: await res.json() };
}

const CHECK_YOUR_EMAIL = { status: 201, body: { verification_required: true, email: EMAIL, email_sent: true } };

describe("migration 0010: one profile per email", () => {
  it("rejects a second profile whose email differs only in letter case", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, EMAIL, 1);
    await expect(seed(sqlite, OTHER_ID, "Pemilik@Example.COM", 0)).rejects.toThrow("UNIQUE constraint failed");
    expect(countAnyCase(sqlite, EMAIL)).toBe(1);
  });

  it("rejects a second profile whose email differs only by surrounding spaces", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, EMAIL, 1);
    await expect(seed(sqlite, OTHER_ID, `  ${EMAIL} `, 0)).rejects.toThrow("UNIQUE constraint failed");
    expect(countAnyCase(sqlite, EMAIL)).toBe(1);
  });
});

describe("signup that loses the insert race", () => {
  it("answers a verified twin with the same 201 as an existing-account signup and mails the owner a notice", async () => {
    const reference = prodWithPendingSqlite();
    await seed(reference, OWNER_ID, EMAIL, 1);
    const expected = await signup(d1FromSqlite(reference));
    expect(expected).toEqual(CHECK_YOUR_EMAIL);
    sent = [];

    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, "Pemilik@Example.com", 1);
    const ownerHash = hashOf(sqlite, OWNER_ID);
    const race = lostRace(sqlite);

    expect(await signup(race.db)).toEqual(expected);
    expect(race.misses()).toBe(1);
    expect(countAnyCase(sqlite, EMAIL)).toBe(1);
    expect(hashOf(sqlite, OWNER_ID)).toBe(ownerHash);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).not.toContain("token=");
  });

  it("takes over an unverified twin the way an existing-account signup does", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, EMAIL, 0);
    const race = lostRace(sqlite);

    expect(await signup(race.db)).toEqual(CHECK_YOUR_EMAIL);
    expect(race.misses()).toBe(1);
    expect(countAnyCase(sqlite, EMAIL)).toBe(1);
    expect(hashOf(sqlite, OWNER_ID)).toBe(await hashPassword(SIGNUP_PASSWORD, EMAIL));
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
    expect(sent[0].text).toContain("token=ev1.");
  });

  it("still answers 500 when the insert fails for another reason", async () => {
    const sqlite = prodWithPendingSqlite();
    const inner = d1FromSqlite(sqlite);
    const db: DbPort = {
      prepare: (sql: string) => {
        const statement = inner.prepare(sql);
        if (!sql.includes("INSERT INTO profiles")) return statement;
        return wrapStatement(statement, {
          run: async () => {
            throw new Error("D1_ERROR: database is locked");
          },
        });
      },
    };

    expect((await signup(db)).status).toBe(500);
  });
});

describe("Google sign-in that loses the insert race", () => {
  it("returns the id of the profile that won", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, "Pemilik@Example.com", 1, null);
    const race = lostRace(sqlite);

    expect(await resolveGoogleUser(race.db, { sub: "g-race", email: EMAIL, email_verified: true })).toEqual({ userId: OWNER_ID });
    expect(race.misses()).toBe(1);
    expect(countAnyCase(sqlite, EMAIL)).toBe(1);
  });

  it("clears the password of an unverified twin, as the existing-profile branch does", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, EMAIL, 0);
    const race = lostRace(sqlite);

    expect(await resolveGoogleUser(race.db, { sub: "g-race", email: EMAIL, email_verified: true })).toEqual({ userId: OWNER_ID });
    expect(race.misses()).toBe(1);
    expect(hashOf(sqlite, OWNER_ID)).toBeNull();
  });
});

describe("confirm-email-change that hits the index", () => {
  // In one process the UPDATE's own NOT EXISTS guard always sees the twin, so the wrapper turns
  // that guard off; the index is then what refuses the write, as it does when D1 interleaves two
  // requests between the guard and the write.
  function guardOff(sqlite: Database): { db: DbPort; rewrites: () => number } {
    const inner = d1FromSqlite(sqlite);
    const guard = "WHERE lower(trim(p2.email)) = ?";
    let rewrites = 0;
    const db: DbPort = {
      prepare: (sql: string) => {
        if (!sql.startsWith("UPDATE profiles SET email") || !sql.includes(guard)) return inner.prepare(sql);
        rewrites += 1;
        return inner.prepare(sql.replace(guard, "WHERE 0 AND lower(trim(p2.email)) = ?"));
      },
    };
    return { db, rewrites: () => rewrites };
  }

  it("answers 409 email_taken and leaves the email unchanged", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, OWNER_ID, EMAIL, 1);
    await seed(sqlite, OTHER_ID, "Baru@Example.com", 1);
    const hash = hashOf(sqlite, OWNER_ID);
    const token = await createLinkToken("email-change", { sub: OWNER_ID, email: NEW_EMAIL }, `${EMAIL}.${hash}`, SECRET);
    const wired = guardOff(sqlite);

    const request = new Request("https://satset.test/api/auth/confirm-email-change", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password: OWNER_PASSWORD }),
    });
    const res = await onRequest({
      request,
      env: { DB: wired.db, JWT_SECRET: SECRET, RESEND_API_KEY: "test-resend-key" },
    } as unknown as Parameters<typeof onRequest>[0]);

    expect(wired.rewrites()).toBe(1);
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code?: string }).code).toBe("email_taken");
    expect((sqlite.query("SELECT email FROM profiles WHERE id = ?").get(OWNER_ID) as { email: string }).email).toBe(EMAIL);
  });
});
