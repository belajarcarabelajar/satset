import { describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { hashToken } from "../../apps/web/src/utils/apiKeyUtils";
import { hashApiKey, lookupApiKey, parseBearerKey } from "../auth/apiKey";
import type { DbPort } from "../db/port";
import { d1FromSqlite, migratedSqlite } from "./d1Sqlite";

const NOW = "2026-11-28T10:00:00.000Z";
const HEX = "0123456789abcdef".repeat(4);
const TOKEN = "satset_sk_" + HEX;

describe("parseBearerKey", () => {
  it("returns the token of a well-formed bearer header", () => {
    expect(parseBearerKey("Bearer " + TOKEN)).toBe(TOKEN);
  });

  it("refuses a missing header, another scheme, a wrong prefix, a short, long or uppercase key, and stray spaces", () => {
    const refused = [
      null,
      "",
      TOKEN,
      "bearer " + TOKEN,
      "Basic " + TOKEN,
      "Bearer sk_" + HEX,
      "Bearer satset_sk_" + HEX.slice(1),
      "Bearer satset_sk_" + HEX + "0",
      "Bearer satset_sk_" + HEX.toUpperCase(),
      "Bearer  " + TOKEN,
      "Bearer " + TOKEN + " ",
    ];
    for (const header of refused) expect(parseBearerKey(header)).toBeNull();
  });
});

describe("hashApiKey", () => {
  it("is SHA-256 as lowercase hex", async () => {
    // FIPS 180-2 test vector for "abc".
    expect(await hashApiKey("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("matches the hash the web app stores when it creates a key", async () => {
    expect(await hashApiKey(TOKEN)).toBe(await hashToken(TOKEN));
  });
});

function seedUser(sqlite: Database, userId: string, inboxKeyId: string | null, items: number): void {
  sqlite.run("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES (?, ?, 'member', 'user', 'reader')", [userId, userId + "@example.com"]);
  sqlite.run(
    "INSERT INTO user_keys (user_id, wrapped_dek_pass, pass_salt, kdf, kdf_iterations, wrapped_dek_recovery, key_id, created_at, updated_at, inbox_key_id) VALUES (?, 'w', 's', 'pbkdf2', 600000, 'r', 'k1', ?, ?, ?)",
    [userId, NOW, NOW, inboxKeyId],
  );
  for (let i = 0; i < items; i++) {
    sqlite.run("INSERT INTO agent_inbox (id, user_id, api_key_id, inbox_key_id, envelope, byte_size, created_at) VALUES (?, ?, 'x', 'ik', 'e', 1, ?)", [
      userId + "-item-" + i,
      userId,
      NOW,
    ]);
  }
}

async function seedKey(sqlite: Database, id: string, userId: string, token: string, extra: { revoked?: number; expiresAt?: string | null; lastUsedAt?: string | null } = {}) {
  sqlite.run(
    "INSERT INTO api_keys (id, user_id, name, created_at, last_used_at, revoked, token_hash, token_preview, expires_at) VALUES (?, ?, 'k', ?, ?, ?, ?, ?, ?)",
    [id, userId, NOW, extra.lastUsedAt ?? null, extra.revoked ?? 0, await hashToken(token), token.slice(-4), extra.expiresAt === undefined ? "2027-01-01T00:00:00.000Z" : extra.expiresAt],
  );
}

/** Ten keys over three users; returns the database and the token of key-7. */
async function tenKeys(): Promise<{ sqlite: Database; tokens: string[] }> {
  // Built from the migrations, not the tables-only snapshot: the token_hash index lives in 0008.
  const sqlite = migratedSqlite();
  seedUser(sqlite, "user-a", "ik-a", 3);
  seedUser(sqlite, "user-b", "ik-b", 0);
  sqlite.run("INSERT INTO profiles (id, email, forum_role, role, blog_role) VALUES ('user-c', 'c@example.com', 'member', 'user', 'reader')");
  const tokens: string[] = [];
  for (let i = 0; i < 10; i++) {
    const token = "satset_sk_" + i.toString(16).repeat(64);
    tokens.push(token);
    const userId = i < 4 ? "user-a" : i < 8 ? "user-b" : "user-c";
    await seedKey(sqlite, "key-" + i, userId, token, i === 2 ? { revoked: 1, lastUsedAt: NOW, expiresAt: null } : {});
  }
  return { sqlite, tokens };
}

function recording(db: DbPort, seen: string[]): DbPort {
  return {
    prepare: (sql: string) => {
      seen.push(sql);
      return db.prepare(sql);
    },
  };
}

describe("lookupApiKey", () => {
  it("returns the key, the user's current inbox key id and the unimported item count", async () => {
    const { sqlite, tokens } = await tenKeys();
    const db = d1FromSqlite(sqlite);

    expect(await lookupApiKey(db, await hashToken(tokens[1]))).toEqual({
      id: "key-1",
      user_id: "user-a",
      revoked: 0,
      expires_at: "2027-01-01T00:00:00.000Z",
      last_used_at: null,
      current_inbox_key_id: "ik-a",
      inbox_count: 3,
      scope: "inbox",
    });
    expect(await lookupApiKey(db, await hashToken(tokens[2]))).toEqual({
      id: "key-2",
      user_id: "user-a",
      revoked: 1,
      expires_at: null,
      last_used_at: NOW,
      current_inbox_key_id: "ik-a",
      inbox_count: 3,
      scope: "inbox",
    });
    expect(await lookupApiKey(db, await hashToken(tokens[5]))).toMatchObject({ id: "key-5", user_id: "user-b", current_inbox_key_id: "ik-b", inbox_count: 0 });
  });

  it("gives a null current inbox key id for a user without user_keys", async () => {
    const { sqlite, tokens } = await tenKeys();
    expect(await lookupApiKey(d1FromSqlite(sqlite), await hashToken(tokens[9]))).toMatchObject({ id: "key-9", user_id: "user-c", current_inbox_key_id: null, inbox_count: 0 });
  });

  it("returns null for a hash no key has", async () => {
    const { sqlite } = await tenKeys();
    expect(await lookupApiKey(d1FromSqlite(sqlite), await hashToken("satset_sk_" + "e".repeat(64)))).toBeNull();
  });

  it("reads once, through the token_hash index and without scanning a table", async () => {
    const { sqlite, tokens } = await tenKeys();
    const seen: string[] = [];
    await lookupApiKey(recording(d1FromSqlite(sqlite), seen), await hashToken(tokens[0]));

    expect(seen).toHaveLength(1);
    const plan = (sqlite.query("EXPLAIN QUERY PLAN " + seen[0]).all("h") as { detail: string }[]).map((row) => row.detail);
    expect(plan.some((detail) => detail.includes("idx_api_keys_token_hash"))).toBe(true);
    expect(plan.filter((detail) => detail.startsWith("SCAN"))).toEqual([]);
  });
});
