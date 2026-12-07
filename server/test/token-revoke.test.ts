import { afterEach, describe, expect, it } from "bun:test";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { api } from "../../apps/web/src/api/client";
import { getUser, signToken } from "../auth/jwt";
import type { DbPort } from "../db/port";
import { prodWithPendingDb } from "./d1Sqlite";

const SECRET = "token-revoke-test-secret";
const USER_ID = "user-revoke-1";
const EMAIL = "keluar@example.com";

async function seedProfile(db: DbPort, id = USER_ID, email = EMAIL): Promise<void> {
  await db
    .prepare(
      "INSERT INTO profiles (id, email, role, forum_role, blog_role, created_at, updated_at) VALUES (?, ?, 'user', 'member', 'reader', ?, ?)",
    )
    .bind(id, email, "2026-11-11T00:00:00Z", "2026-11-11T00:00:00Z")
    .run();
}

function bearer(token: string): Request {
  return new Request("https://satset.test/api/db", { headers: { Authorization: `Bearer ${token}` } });
}

async function logout(db: DbPort, token: string | null): Promise<Response> {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  const request = new Request("https://satset.test/api/auth/logout", { method: "POST", headers });
  const env = { DB: db, JWT_SECRET: SECRET };
  return await onRequest({ request, env } as unknown as Parameters<typeof onRequest>[0]);
}

describe("POST /api/auth/logout", () => {
  it("rejects a token issued before the logout", async () => {
    const db = prodWithPendingDb();
    await seedProfile(db);
    const old = await signToken({ sub: USER_ID, email: EMAIL }, SECRET, Date.now() - 60_000);
    expect(await getUser(bearer(old), { DB: db, JWT_SECRET: SECRET })).toEqual({ id: USER_ID, email: EMAIL });

    const res = await logout(db, old);

    expect(res.status).toBe(200);
    expect(await getUser(bearer(old), { DB: db, JWT_SECRET: SECRET })).toBeNull();
  });

  it("accepts a token issued after the logout", async () => {
    const db = prodWithPendingDb();
    await seedProfile(db);
    const old = await signToken({ sub: USER_ID, email: EMAIL }, SECRET, Date.now() - 60_000);
    expect((await logout(db, old)).status).toBe(200);

    const fresh = await signToken({ sub: USER_ID, email: EMAIL }, SECRET);

    expect(await getUser(bearer(fresh), { DB: db, JWT_SECRET: SECRET })).toEqual({ id: USER_ID, email: EMAIL });
  });

  it("leaves other users' tokens valid", async () => {
    const db = prodWithPendingDb();
    await seedProfile(db);
    await seedProfile(db, "user-revoke-2", "lain@example.com");
    const mine = await signToken({ sub: USER_ID }, SECRET, Date.now() - 60_000);
    const theirs = await signToken({ sub: "user-revoke-2" }, SECRET, Date.now() - 60_000);

    expect((await logout(db, mine)).status).toBe(200);

    expect(await getUser(bearer(theirs), { DB: db, JWT_SECRET: SECRET })).toEqual({ id: "user-revoke-2" });
  });

  it("answers 401 without a valid token", async () => {
    const db = prodWithPendingDb();
    expect((await logout(db, null)).status).toBe(401);
    expect((await logout(db, "not.a.token")).status).toBe(401);
  });
});

describe("web signOut", () => {
  const realFetch = globalThis.fetch;
  const realStorage = (globalThis as { localStorage?: Storage }).localStorage;

  function memoryStorage(initial: Record<string, string>): Storage {
    const data = new Map(Object.entries(initial));
    return {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key: string) => data.get(key) ?? null,
      key: (index: number) => [...data.keys()][index] ?? null,
      removeItem: (key: string) => void data.delete(key),
      setItem: (key: string, value: string) => void data.set(key, value),
    };
  }

  afterEach(() => {
    globalThis.fetch = realFetch;
    (globalThis as { localStorage?: Storage }).localStorage = realStorage;
  });

  it("calls the logout endpoint with the stored token, then clears the session", async () => {
    const storage = memoryStorage({ "satset-session": JSON.stringify({ access_token: "tok-123" }) });
    (globalThis as { localStorage?: Storage }).localStorage = storage;
    const calls: { url: string; method?: string; auth?: string | null; hadSession: boolean }[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({
        url: String(input),
        method: init?.method,
        auth: new Headers(init?.headers).get("Authorization"),
        hadSession: storage.getItem("satset-session") !== null,
      });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;

    const result = await api.auth.signOut();

    expect(result).toEqual({ error: null });
    expect(calls).toEqual([{ url: "/api/auth/logout", method: "POST", auth: "Bearer tok-123", hadSession: true }]);
    expect(storage.getItem("satset-session")).toBeNull();
  });

  it("still clears the session when the logout call fails", async () => {
    const storage = memoryStorage({ "satset-session": JSON.stringify({ access_token: "tok-123" }) });
    (globalThis as { localStorage?: Storage }).localStorage = storage;
    globalThis.fetch = (async () => {
      throw new TypeError("offline");
    }) as unknown as typeof fetch;

    expect(await api.auth.signOut()).toEqual({ error: null });
    expect(storage.getItem("satset-session")).toBeNull();
  });
});
