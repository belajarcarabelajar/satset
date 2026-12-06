import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// Forum thread rows that ask for a forum_categories embed get their category,
// read on the server, holding only the requested columns the category policy lets
// a reader see.
const A = "user-a";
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
const byId = (body: unknown) => Object.fromEntries(rows(body).map((r) => [r.id, r.forum_categories]));

async function seedCategory(id: string, restricted = 0) {
  await exec(
    "INSERT INTO forum_categories (id, name, slug, description, icon, color, is_restricted, thread_count, sort_order, created_at, updated_at) VALUES (?, ?, ?, 'desc', 'icon-x', '#123456', ?, 2, 1, ?, ?)",
    id,
    `name-${id}`,
    `slug-${id}`,
    restricted,
    NOW,
    NOW,
  );
}

async function seedThread(id: string, categoryId: string) {
  await exec(
    "INSERT INTO forum_threads (id, category_id, user_id, title, content, is_pinned, is_locked, view_count, reply_count, created_at, updated_at) VALUES (?, ?, ?, 'Judul', 'Isi', 0, 0, 0, 0, ?, ?)",
    id,
    categoryId,
    A,
    NOW,
    NOW,
  );
}

beforeEach(async () => {
  db = freshDb();
  await exec(
    "INSERT INTO profiles (id, display_name, email, avatar_url, role, forum_role, blog_role, created_at, updated_at) VALUES (?, 'name-a', 'a@example.com', 'https://img.example.com/a.png', 'user', 'member', 'reader', ?, ?)",
    A,
    NOW,
    NOW,
  );
  await seedCategory("cat-1");
  await seedCategory("cat-2", 1);
  await seedThread("thread-1", "cat-1");
  await seedThread("thread-2", "cat-2");
  await seedThread("thread-gone", "cat-gone");
});

describe("category card on forum thread rows", () => {
  test("rows carry exactly the requested category columns, and null when the category is gone", async () => {
    const fields = "id, forum_categories!forum_threads_category_id_fkey(name, slug, color, icon, is_restricted)";
    const res = await handleDb(req("forum_threads", "select", { fields }), as(A), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual({
      "thread-1": { name: "name-cat-1", slug: "slug-cat-1", color: "#123456", icon: "icon-x", is_restricted: false },
      "thread-2": { name: "name-cat-2", slug: "slug-cat-2", color: "#123456", icon: "icon-x", is_restricted: true },
      "thread-gone": null,
    });
  });

  test("a star asks for every readable category column", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, forum_categories(*)" }), as(A), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)["thread-1"]).toEqual({
      id: "cat-1",
      name: "name-cat-1",
      slug: "slug-cat-1",
      description: "desc",
      icon: "icon-x",
      color: "#123456",
      is_restricted: false,
      thread_count: 2,
      sort_order: 1,
      created_at: NOW,
      updated_at: NOW,
    });
  });

  test("unknown or unreadable category columns are ignored, not refused", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, forum_categories(name, password, rowid)" }), as(A), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)["thread-1"]).toEqual({ name: "name-cat-1" });
  });

  test("more categories than one lookup batch all get their card", async () => {
    for (let i = 0; i < 95; i++) {
      await seedCategory(`cat-many-${i}`);
      await seedThread(`thread-many-${i}`, `cat-many-${i}`);
    }
    const res = await handleDb(req("forum_threads", "select", { fields: "id, forum_categories(slug)" }), as(A), db);
    expect(res.status).toBe(200);
    const cards = byId(res.body);
    for (let i = 0; i < 95; i++) expect(cards[`thread-many-${i}`]).toEqual({ slug: `slug-cat-many-${i}` });
  });

  test("the author card and the category card come back together, with count exact", async () => {
    const fields = "id, forum_categories(name), profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)";
    const res = await handleDb(req("forum_threads", "select", { fields, count: "exact" } as Partial<DbRequest>), as(A), db);
    expect(res.status).toBe(200);
    expect(res.count).toBe(3);
    expect(rows(res.body).find((r) => r.id === "thread-1")).toEqual({
      id: "thread-1",
      is_mine: true,
      forum_categories: { name: "name-cat-1" },
      profiles: { display_name: "name-a", avatar_url: "https://img.example.com/a.png" },
    });
  });

  test("the internal category alias is not a column the client can name", async () => {
    for (const extra of [{ fields: "id, __category_ref" }, { orderBy: { column: "__category_ref", ascending: true } }]) {
      const res = await handleDb(req("forum_threads", "select", extra as Partial<DbRequest>), as(A), db);
      expect(res.status).toBe(400);
    }
  });

  test("a select without a forum_categories embed carries no category", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, title" }), as(A), db);
    expect(res.status).toBe(200);
    for (const row of rows(res.body)) expect(Object.keys(row)).not.toContain("forum_categories");
  });

  test("a signed-out caller cannot read threads, so never sees a category card", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, forum_categories(name)" }), null, db);
    expect(res.status).toBe(401);
  });
});

// The forum's 0/1 columns reach the client as true/false, so a JSX `{flag && ...}`
// never renders a stray "0".
describe("forum flags come back as booleans", () => {
  test("a direct forum_categories read gives is_restricted as a boolean", async () => {
    const res = await handleDb(req("forum_categories", "select", { fields: "id, is_restricted" }), as(A), db);
    expect(res.status).toBe(200);
    const flags = Object.fromEntries(rows(res.body).map((r) => [r.id, r.is_restricted]));
    expect(flags["cat-1"]).toBe(false);
    expect(flags["cat-2"]).toBe(true);
  });

  test("forum_threads gives is_pinned and is_locked as booleans", async () => {
    await exec("UPDATE forum_threads SET is_pinned = 1, is_locked = 1 WHERE id = 'thread-2'");
    const res = await handleDb(req("forum_threads", "select", { fields: "id, is_pinned, is_locked" }), as(A), db);
    expect(res.status).toBe(200);
    const flags = Object.fromEntries(rows(res.body).map((r) => [r.id, [r.is_pinned, r.is_locked]]));
    expect(flags["thread-1"]).toEqual([false, false]);
    expect(flags["thread-2"]).toEqual([true, true]);
  });
});
