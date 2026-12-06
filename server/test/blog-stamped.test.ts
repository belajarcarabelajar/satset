import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

const A = "user-a";
const B = "user-b";
const ADMIN = "user-blog-admin";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

async function one(sql: string, ...params: unknown[]) {
  return db.prepare(sql).bind(...params).first<Record<string, unknown>>();
}

function req(table: string, action: string, extra: Partial<DbRequest> = {}): DbRequest {
  return { table, action, filters: [], data: null, orderBy: null, range: null, limit: null, fields: "*", ...extra };
}

const as = (id: string) => ({ id });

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

// blog_posts.updated_by is the id of whoever last wrote the post, set by the server on insert and update.
beforeEach(async () => {
  db = freshDb();
  await seedProfile(A, "author");
  await seedProfile(B, "reader");
  await seedProfile(ADMIN, "admin");
  await exec(
    "INSERT INTO blog_posts (id, title, slug, content, author_id, status, updated_by, created_at, updated_at) VALUES ('post-a', 'Judul', 'post-a', 'isi', ?, 'draft', ?, ?, ?)",
    A,
    A,
    NOW,
    NOW,
  );
});

const updatedBy = async (id: string) => (await one("SELECT updated_by FROM blog_posts WHERE id = ?", id))?.updated_by;

describe("blog_posts.updated_by is set by the server", () => {
  test("insert stores the caller, ignoring a client value without refusing the write", async () => {
    const data = { id: "post-new", title: "Baru", slug: "post-new", content: "isi", status: "draft", updated_by: B };
    const res = await handleDb(req("blog_posts", "insert", { data }), as(A), db);
    expect(res.status).toBe(201);
    expect(await updatedBy("post-new")).toBe(A);
  });

  test("an update by another editor stores that editor", async () => {
    const res = await handleDb(req("blog_posts", "update", { data: { title: "Diubah" }, filters: [{ col: "id", op: "eq", val: "post-a" }] }), as(ADMIN), db);
    expect(res.status).toBe(200);
    expect(await updatedBy("post-a")).toBe(ADMIN);
  });

  test("an update that only sends updated_by is accepted and changes nothing", async () => {
    const res = await handleDb(req("blog_posts", "update", { data: { updated_by: B }, filters: [{ col: "id", op: "eq", val: "post-a" }] }), as(ADMIN), db);
    expect(res.status).toBe(200);
    expect(await updatedBy("post-a")).toBe(A);
  });

  test("an update naming someone else in updated_by still stores the caller", async () => {
    const res = await handleDb(
      req("blog_posts", "update", { data: { title: "Diubah", updated_by: B }, filters: [{ col: "id", op: "eq", val: "post-a" }] }),
      as(ADMIN),
      db,
    );
    expect(res.status).toBe(200);
    expect(await updatedBy("post-a")).toBe(ADMIN);
  });
});
