// Value checks the gateway applies to written columns (TableRules.valueChecks):
// api_keys.expires_at at most 90 days ahead, profiles.avatar_url from allowed hosts only.
import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

const A = "user-a";
const DAY_MS = 24 * 60 * 60 * 1000;

let db: DbPort;

function req(table: string, action: string, extra: Partial<DbRequest> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra } as DbRequest;
}

const inDays = (days: number) => new Date(Date.now() + days * DAY_MS).toISOString();

const keyRow = (extra: Record<string, unknown>) => ({ name: "kunci", token_hash: "h", token_preview: "sk_1", ...extra });

beforeEach(async () => {
  db = freshDb();
  await db
    .prepare("INSERT INTO profiles (id, email, display_name, forum_role, role, created_at, updated_at) VALUES (?, ?, ?, 'member', 'user', ?, ?)")
    .bind(A, "a@example.com", "A", "2026-01-01T00:00:00.000Z", "2026-01-01T00:00:00.000Z")
    .run();
  await db
    .prepare("INSERT INTO api_keys (id, user_id, name, token_hash, token_preview, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)")
    .bind("key-1", A, "lama", "h0", "sk_0", inDays(10), "2026-01-01T00:00:00.000Z")
    .run();
});

describe("api_keys.expires_at: at most 90 days", () => {
  test("insert with the 90-day expiry the web app sends is accepted", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({ expires_at: inDays(90) }) }), { id: A }, db);
    expect(res.status).toBe(201);
  });

  test("insert with an expiry in the past is accepted (an expired key is harmless)", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({ expires_at: "2026-01-01T00:00:00.000Z" }) }), { id: A }, db);
    expect(res.status).toBe(201);
  });

  test("insert with 91 days is rejected", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({ expires_at: inDays(91) }) }), { id: A }, db);
    expect(res.status).toBe(400);
    expect((res.body as { code: string }).code).toBe("bad_value");
  });

  test("insert with a null expiry (never expires) is rejected", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({ expires_at: null }) }), { id: A }, db);
    expect(res.status).toBe(400);
  });

  test("insert without expires_at is rejected", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({}) }), { id: A }, db);
    expect(res.status).toBe(400);
  });

  test("insert with an unparseable expiry is rejected", async () => {
    const res = await handleDb(req("api_keys", "insert", { data: keyRow({ expires_at: "nanti saja" }) }), { id: A }, db);
    expect(res.status).toBe(400);
  });

  test("update extending a key to 365 days is rejected", async () => {
    const res = await handleDb(
      req("api_keys", "update", { data: { expires_at: inDays(365) }, filters: [{ col: "id", op: "eq", val: "key-1" }] }),
      { id: A },
      db,
    );
    expect(res.status).toBe(400);
  });

  test("update setting the expiry to null is rejected", async () => {
    const res = await handleDb(
      req("api_keys", "update", { data: { expires_at: null }, filters: [{ col: "id", op: "eq", val: "key-1" }] }),
      { id: A },
      db,
    );
    expect(res.status).toBe(400);
  });

  test("update that only revokes a key is accepted", async () => {
    const res = await handleDb(
      req("api_keys", "update", { data: { revoked: true }, filters: [{ col: "id", op: "eq", val: "key-1" }] }),
      { id: A },
      db,
    );
    expect(res.status).toBe(200);
  });
});

describe("profiles.avatar_url: own media host or Google only, https only", () => {
  const setAvatar = (avatar_url: unknown) =>
    handleDb(req("profiles", "update", { data: { avatar_url }, filters: [{ col: "id", op: "eq", val: A }] }), { id: A }, db);

  // The URL Profile.tsx writes after an upload: getPublicUrl on the production origin, then toMediaUrl.
  test("the upload URL on the app's own host is accepted", async () => {
    expect((await setAvatar(`https://satset.belajarcarabelajar.com/api/storage/avatars/${A}/avatar-1.webp`)).status).toBe(200);
  });

  test("the legacy media host is accepted", async () => {
    expect((await setAvatar(`https://media.belajarcarabelajar.com/storage/v1/object/public/avatars/${A}/a.png`)).status).toBe(200);
  });

  test("a Google profile picture is accepted", async () => {
    expect((await setAvatar("https://lh3.googleusercontent.com/a/ACg8ocK=s96-c")).status).toBe(200);
  });

  test("null clears the avatar", async () => {
    expect((await setAvatar(null)).status).toBe(200);
  });

  test("an empty string clears the avatar", async () => {
    expect((await setAvatar("")).status).toBe(200);
  });

  test.each([
    ["http on an allowed host", "http://lh3.googleusercontent.com/a/x"],
    ["another host", "https://evil.example/tracker.png"],
    ["an allowed host as a prefix", "https://lh3.googleusercontent.com.evil.example/x.png"],
    ["an allowed host in the path", "https://evil.example/lh3.googleusercontent.com/x.png"],
    ["userinfo before another host", "https://lh3.googleusercontent.com@evil.example/x.png"],
    ["a javascript URL", "javascript:alert(1)"],
    ["a data URL", "data:image/png;base64,AAAA"],
    ["a relative path", "/api/storage/avatars/user-a/x.webp"],
    ["a non-string", 42],
  ])("%s is rejected", async (_label, url) => {
    const res = await setAvatar(url);
    expect(res.status).toBe(400);
    expect((res.body as { code: string }).code).toBe("bad_value");
  });

  test("insert with a foreign avatar host is rejected", async () => {
    const res = await handleDb(req("profiles", "insert", { data: { id: "user-new", avatar_url: "https://evil.example/x.png" } }), { id: "user-new" }, db);
    expect(res.status).toBe(400);
  });
});
