import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

const A = "user-a";
const B = "user-b";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

function req(table: string, action: string, extra: Partial<DbRequest> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra };
}

const as = (id: string) => ({ id });
type Row = Record<string, unknown>;
const rows = (body: unknown) => body as Row[];

async function seedProfile(id: string, blogRole: string | null = "reader") {
  await exec(
    "INSERT INTO profiles (id, display_name, email, avatar_url, role, forum_role, blog_role, created_at, updated_at) VALUES (?, ?, ?, ?, 'user', 'member', ?, ?, ?)",
    id,
    `name-${id}`,
    `${id}@example.com`,
    `https://img.example.com/${id}.png`,
    blogRole,
    NOW,
    NOW,
  );
}

// Profiles are own-rows only: a signed-in caller must not list other users' ids, names or avatars.
beforeEach(async () => {
  db = freshDb();
  await seedProfile(A);
  await seedProfile(B);
});

describe("profiles read scope", () => {
  for (const fields of ["id, display_name, avatar_url", "display_name, avatar_url", "id"]) {
    test(`select ${fields} returns only the caller's own row`, async () => {
      const res = await handleDb(req("profiles", "select", { fields }), as(B), db);
      expect(res.status).toBe(200);
      expect(rows(res.body)).toHaveLength(1);
      if (fields.includes("id")) expect(rows(res.body)[0].id).toBe(B);
      else expect(rows(res.body)[0].display_name).toBe(`name-${B}`);
    });
  }

  test("count with only id counts the caller's own row", async () => {
    const res = await handleDb(req("profiles", "count", { fields: "id" }), as(B), db);
    expect(res.status).toBe(200);
    expect(res.body).toBe(1);
  });

  test("filtering on another user's id returns no row", async () => {
    const res = await handleDb(req("profiles", "select", { fields: "id, display_name", filters: [{ col: "id", op: "eq", val: A }] }), as(B), db);
    expect(res.status).toBe(200);
    expect(rows(res.body)).toEqual([]);
  });

  test("the caller still reads their own profile", async () => {
    const res = await handleDb(req("profiles", "select", { fields: "display_name, avatar_url", filters: [{ col: "id", op: "eq", val: B }] }), as(B), db);
    expect(res.status).toBe(200);
    expect(rows(res.body)).toEqual([{ display_name: `name-${B}`, avatar_url: `https://img.example.com/${B}.png` }]);
  });
});
