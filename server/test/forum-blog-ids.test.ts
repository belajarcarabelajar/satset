import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// CWE-200: forum and blog responses must not carry raw user ids. Each row
// says only whether the caller owns it, through a server-computed is_mine.
const A = "user-a";
const B = "user-b";
const M = "user-mod";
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
type Row = Record<string, unknown>;
const rows = (body: unknown) => body as Row[];

async function seedProfile(id: string, forumRole = "member", blogRole: string | null = "reader") {
  await exec(
    "INSERT INTO profiles (id, display_name, email, role, forum_role, blog_role, created_at, updated_at) VALUES (?, ?, ?, 'user', ?, ?, ?, ?)",
    id,
    `name-${id}`,
    `${id}@example.com`,
    forumRole,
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

async function seedReply(id: string, owner: string) {
  await exec(
    "INSERT INTO forum_replies (id, thread_id, user_id, content, created_at, updated_at) VALUES (?, 'thread-a', ?, 'balasan', ?, ?)",
    id,
    owner,
    NOW,
    NOW,
  );
}

async function seedPost(id: string, author: string) {
  await exec(
    "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at, updated_by, created_at, updated_at) VALUES (?, 'Judul', ?, 'isi', ?, 'published', ?, ?, ?, ?)",
    id,
    id,
    author,
    NOW,
    author,
    NOW,
    NOW,
  );
}

beforeEach(async () => {
  db = freshDb();
  await seedProfile(A, "member", "author");
  await seedProfile(B);
  await seedProfile(M, "moderator");
  await seedProfile(ADMIN, "member", "admin");
  await seedThread("thread-a", A, B);
  await seedThread("thread-b", B, A);
  await seedReply("reply-a", A);
  await seedReply("reply-b", B);
  await seedPost("post-a", A);
});

const mineById = (body: unknown) => Object.fromEntries(rows(body).map((r) => [r.id, r.is_mine]));

describe("forum select hides user ids", () => {
  test("forum_threads rows carry is_mine and no user_id or last_reply_by", async () => {
    const res = await handleDb(req("forum_threads", "select"), as(B), db);
    expect(res.status).toBe(200);
    for (const row of rows(res.body)) {
      expect(Object.keys(row)).not.toContain("user_id");
      expect(Object.keys(row)).not.toContain("last_reply_by");
    }
    expect(mineById(res.body)).toEqual({ "thread-a": false, "thread-b": true });
  });

  test("forum_replies rows carry is_mine and no user_id", async () => {
    const res = await handleDb(req("forum_replies", "select"), as(B), db);
    expect(res.status).toBe(200);
    for (const row of rows(res.body)) expect(Object.keys(row)).not.toContain("user_id");
    expect(mineById(res.body)).toEqual({ "reply-a": false, "reply-b": true });
  });

  test("is_mine comes back with an explicit field list, and naming it is not an error", async () => {
    const res = await handleDb(req("forum_threads", "select", { fields: "id, title, is_mine" }), as(A), db);
    expect(res.status).toBe(200);
    expect(rows(res.body).find((r) => r.id === "thread-a")).toEqual({ id: "thread-a", title: "Judul", is_mine: true });
  });
});

describe("hidden columns are unknown to the client", () => {
  const cases: Array<[string, Partial<DbRequest>]> = [
    ["fields user_id", { fields: "id, user_id" }],
    ["fields last_reply_by", { fields: "id, last_reply_by" }],
    ["filter user_id", { filters: [{ col: "user_id", op: "eq", val: A }] }],
    ["or() on user_id", { filters: [{ op: "or", val: `user_id.eq.${A}` }] }],
    ["orderBy last_reply_by", { orderBy: { column: "last_reply_by", ascending: true } }],
  ];
  for (const [name, extra] of cases) {
    test(`forum_threads ${name} is 400 unknown_column`, async () => {
      const res = await handleDb(req("forum_threads", "select", extra), as(A), db);
      expect(res.status).toBe(400);
      expect((res.body as Row).code).toBe("unknown_column");
    });
  }

  test("forum_replies filter user_id is 400 unknown_column", async () => {
    const res = await handleDb(req("forum_replies", "select", { filters: [{ col: "user_id", op: "eq", val: A }] }), as(A), db);
    expect(res.status).toBe(400);
    expect((res.body as Row).code).toBe("unknown_column");
  });

  for (const col of ["author_id", "updated_by"]) {
    test(`blog_posts fields ${col} is 400 unknown_column for signed-in and anonymous callers`, async () => {
      for (const actor of [as(A), null]) {
        const res = await handleDb(req("blog_posts", "select", { fields: `id, ${col}` }), actor, db);
        expect(res.status).toBe(400);
        expect((res.body as Row).code).toBe("unknown_column");
      }
    });
  }
});

describe("blog_posts hides author ids", () => {
  const noAuthorIds = (body: unknown) => {
    for (const row of rows(body)) {
      expect(Object.keys(row)).not.toContain("author_id");
      expect(Object.keys(row)).not.toContain("updated_by");
    }
  };

  test("anonymous reader: no author_id or updated_by, is_mine false", async () => {
    const res = await handleDb(req("blog_posts", "select"), null, db);
    expect(res.status).toBe(200);
    noAuthorIds(res.body);
    expect(mineById(res.body)).toEqual({ "post-a": false });
  });

  test("the author reading their own post: is_mine true, no author_id", async () => {
    const res = await handleDb(req("blog_posts", "select"), as(A), db);
    expect(res.status).toBe(200);
    noAuthorIds(res.body);
    expect(mineById(res.body)).toEqual({ "post-a": true });
  });

  test("a blog admin reading another author's post: is_mine false, no author_id", async () => {
    const res = await handleDb(req("blog_posts", "select"), as(ADMIN), db);
    expect(res.status).toBe(200);
    noAuthorIds(res.body);
    expect(mineById(res.body)).toEqual({ "post-a": false });
  });

  test("the author updating their post with returning gets is_mine true and no author ids", async () => {
    const res = await handleDb(
      req("blog_posts", "update", { data: { title: "Baru", updated_by: A }, filters: [{ col: "id", op: "eq", val: "post-a" }], returning: true } as Partial<DbRequest>),
      as(A),
      db,
    );
    expect(res.status).toBe(200);
    noAuthorIds(res.body);
    expect(mineById(res.body)).toEqual({ "post-a": true });
    expect(await one("SELECT title, updated_by FROM blog_posts WHERE id = 'post-a'")).toEqual({ title: "Baru", updated_by: A });
  });
});

describe("forum writes", () => {
  test("insert with returning: is_mine true, no user_id, stored user_id is the caller", async () => {
    const res = await handleDb(
      req("forum_threads", "insert", {
        data: { id: "thread-new", category_id: "cat-1", title: "Baru", content: "Isi", user_id: B },
        returning: true,
      } as Partial<DbRequest>),
      as(A),
      db,
    );
    expect(res.status).toBe(201);
    const [row] = rows(res.body);
    expect(row.id).toBe("thread-new");
    expect(row.is_mine).toBe(true);
    expect(Object.keys(row)).not.toContain("user_id");
    expect(Object.keys(row)).not.toContain("last_reply_by");
    expect(await one("SELECT user_id FROM forum_threads WHERE id = 'thread-new'")).toEqual({ user_id: A });
  });

  test("delete with returning reports is_mine without user_id", async () => {
    const res = await handleDb(
      req("forum_replies", "delete", { filters: [{ col: "id", op: "eq", val: "reply-b" }], returning: true } as Partial<DbRequest>),
      as(M),
      db,
    );
    expect(res.status).toBe(200);
    expect(rows(res.body)).toHaveLength(1);
    expect(Object.keys(rows(res.body)[0])).not.toContain("user_id");
    expect(rows(res.body)[0].is_mine).toBe(false);
  });

  test("the owner updates and deletes their own reply", async () => {
    const filters = [{ col: "id", op: "eq", val: "reply-a" }];
    const updated = await handleDb(req("forum_replies", "update", { data: { content: "diubah" }, filters }), as(A), db);
    expect(updated.body).toEqual({ success: true, count: 1 });
    expect((await one("SELECT content FROM forum_replies WHERE id = 'reply-a'"))?.content).toBe("diubah");
    const deleted = await handleDb(req("forum_replies", "delete", { filters }), as(A), db);
    expect(deleted.body).toEqual({ success: true, count: 1 });
    expect(await one("SELECT id FROM forum_replies WHERE id = 'reply-a'")).toBeNull();
  });

  test("a moderator deletes another user's reply", async () => {
    const res = await handleDb(req("forum_replies", "delete", { filters: [{ col: "id", op: "eq", val: "reply-a" }] }), as(M), db);
    expect(res.body).toEqual({ success: true, count: 1 });
  });

  test("a non-owner update of a reply changes nothing", async () => {
    const res = await handleDb(
      req("forum_replies", "update", { data: { content: "dibajak" }, filters: [{ col: "id", op: "eq", val: "reply-a" }] }),
      as(B),
      db,
    );
    expect(res.body).toEqual({ success: true, count: 0 });
    expect((await one("SELECT content FROM forum_replies WHERE id = 'reply-a'"))?.content).toBe("balasan");
  });
});

describe("insert echo without returning", () => {
  test("forum_replies insert echoes is_mine true and no user_id", async () => {
    const res = await handleDb(
      req("forum_replies", "insert", { data: { id: "reply-new", thread_id: "thread-a", content: "baru", user_id: B } }),
      as(A),
      db,
    );
    expect(res.status).toBe(201);
    expect(rows(res.body)).toHaveLength(1);
    const [row] = rows(res.body);
    expect(row.id).toBe("reply-new");
    expect(row.content).toBe("baru");
    expect(row.is_mine).toBe(true);
    expect(Object.keys(row)).not.toContain("user_id");
    expect(await one("SELECT user_id FROM forum_replies WHERE id = 'reply-new'")).toEqual({ user_id: A });
  });

  test("blog_posts insert by an author echoes is_mine true and no author_id or updated_by", async () => {
    const res = await handleDb(
      req("blog_posts", "insert", { data: { id: "post-new", title: "Baru", slug: "baru", content: "isi", status: "draft", updated_by: A } }),
      as(A),
      db,
    );
    expect(res.status).toBe(201);
    const [row] = rows(res.body);
    expect(row.id).toBe("post-new");
    expect(row.title).toBe("Baru");
    expect(row.is_mine).toBe(true);
    expect(Object.keys(row)).not.toContain("author_id");
    expect(Object.keys(row)).not.toContain("updated_by");
    expect(await one("SELECT author_id, updated_by FROM blog_posts WHERE id = 'post-new'")).toEqual({ author_id: A, updated_by: A });
  });

  test("a table without mine keeps echoing the stored row, user_id included", async () => {
    const res = await handleDb(
      req("forum_read_status", "insert", { data: { thread_id: "thread-a", last_read_at: NOW } }),
      as(A),
      db,
    );
    expect(res.status).toBe(201);
    expect(res.body).toEqual([{ thread_id: "thread-a", last_read_at: NOW, user_id: A }]);
  });
});
