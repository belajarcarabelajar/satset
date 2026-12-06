import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// Forum and blog rows that ask for a profiles embed get the owner's display name and
// avatar, looked up on the server; no id leaves the server and the embed's own column
// list or fk hint cannot widen it.
const A = "user-a";
const B = "user-b";
const GONE = "user-gone";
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
const byId = (body: unknown) => Object.fromEntries(rows(body).map((r) => [r.id, r.profiles]));
const card = (id: string) => ({ display_name: `name-${id}`, avatar_url: `https://img.example.com/${id}.png` });

async function seedProfile(id: string, blogRole = "reader") {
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

async function seedThread(id: string, owner: string, lastReplyBy: string) {
  await exec(
    "INSERT INTO forum_threads (id, category_id, user_id, title, content, is_pinned, is_locked, view_count, reply_count, last_reply_by, created_at, updated_at) VALUES (?, 'cat-1', ?, 'Judul', 'Isi', 0, 0, 0, 0, ?, ?, ?)",
    id,
    owner,
    lastReplyBy,
    NOW,
    NOW,
  );
}

beforeEach(async () => {
  db = freshDb();
  await seedProfile(A, "author");
  await seedProfile(B);
  await seedThread("thread-a", A, B);
  await seedThread("thread-b", B, A);
  await seedThread("thread-gone", GONE, A);
  await exec("INSERT INTO forum_replies (id, thread_id, user_id, content, created_at, updated_at) VALUES ('reply-b', 'thread-a', ?, 'balasan', ?, ?)", B, NOW, NOW);
  await exec(
    "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at, updated_by, created_at, updated_at) VALUES ('post-a', 'Judul', 'post-a', 'isi', ?, 'published', ?, ?, ?, ?)",
    A,
    NOW,
    A,
    NOW,
    NOW,
  );
});

describe("author card on forum and blog rows", () => {
  test("forum_threads rows carry the owner's card, and null when the profile is gone", async () => {
    const fields = "*, profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)";
    const res = await handleDb(req("forum_threads", "select", { fields }), as(B), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual({ "thread-a": card(A), "thread-b": card(B), "thread-gone": null });
  });

  test("forum_replies rows carry the owner's card", async () => {
    const fields = "*, profiles!forum_replies_user_id_profiles_fkey(display_name, avatar_url)";
    const res = await handleDb(req("forum_replies", "select", { fields }), as(A), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual({ "reply-b": card(B) });
  });

  test("a logged-out blog reader gets the author's card", async () => {
    const res = await handleDb(req("blog_posts", "select", { fields: "*, blog_categories(*), profiles!author_id(display_name, avatar_url)" }), null, db);
    expect(res.status).toBe(200);
    expect(byId(res.body)).toEqual({ "post-a": card(A) });
  });

  test("the embed's own column list cannot ask for more than the card", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, profiles(id, email, phone_number)" }), as(B), db);
    expect(res.status).toBe(200);
    expect(rows(res.body).find((r) => r.id === "thread-a")).toEqual({ id: "thread-a", is_mine: false, profiles: card(A) });
  });

  test("a different fk hint still resolves the row owner, never another column", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, profiles!last_reply_by(display_name)" }), as(B), db);
    expect(res.status).toBe(200);
    expect(byId(res.body)["thread-a"]).toEqual(card(A));
  });

  test("more owners than one lookup batch all get their card", async () => {
    for (let i = 0; i < 95; i++) {
      const owner = `user-many-${i}`;
      await seedProfile(owner);
      await seedThread(`thread-many-${i}`, owner, A);
    }
    const res = await handleDb(req("forum_threads", "select", { fields: "id, profiles(display_name, avatar_url)" }), as(B), db);
    expect(res.status).toBe(200);
    const cards = byId(res.body);
    for (let i = 0; i < 95; i++) expect(cards[`thread-many-${i}`]).toEqual(card(`user-many-${i}`));
  });

  test("count exact with an embed still counts and still carries cards", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "*, profiles(display_name, avatar_url)", count: "exact" } as Partial<DbRequest>), as(B), db);
    expect(res.status).toBe(200);
    expect(res.count).toBe(3);
    expect(byId(res.body)["thread-b"]).toEqual(card(B));
  });

  test("the internal owner alias is not a column the client can name", async () => {
    for (const extra of [{ fields: "id, __author_owner" }, { orderBy: { column: "__author_owner", ascending: true } }]) {
      const res = await handleDb(req("forum_threads", "select", extra as Partial<DbRequest>), as(B), db);
      expect(res.status).toBe(400);
    }
  });

  test("a select without a profiles embed carries no card", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, title" }), as(B), db);
    expect(res.status).toBe(200);
    for (const row of rows(res.body)) expect(Object.keys(row)).not.toContain("profiles");
  });
});
