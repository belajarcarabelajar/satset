import { beforeEach, describe, expect, test } from "bun:test";
import { onRequest } from "../../functions/api/db";
import type { DbPort } from "../db/port";
import { prodWithPendingDb } from "./d1Sqlite";
import { signTestToken } from "./token";

const SECRET = "test";
const A = "user-a";
const B = "user-b";
const AUTHOR = "author-1";
// Default per-table cap chosen in the plan (Assumptions: limit default 500).
const MAX_LIMIT = 500;

let db: DbPort;
let tokenA: string;
let tokenAuthor: string;

type Ctx = Parameters<typeof onRequest>[0];

interface CallResult {
  status: number;
  json: unknown;
  headers: Headers;
}

// Mirrors the body the client shim sends (apps/web/src/api/client.ts).
function shimBody(table: string, action: string, extra: Record<string, unknown> = {}) {
  return {
    table,
    action,
    filters: [],
    data: null,
    orderBy: null,
    range: null,
    limit: null,
    fields: "*",
    ...extra,
  };
}

async function call(body: unknown, token?: string): Promise<CallResult> {
  const request = new Request("http://localhost/api/db", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const ctx = { request, env: { DB: db, JWT_SECRET: SECRET } } as unknown as Ctx;
  const res = await onRequest(ctx);
  const text = await res.text();
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, json, headers: res.headers };
}

function rows(result: CallResult): Array<Record<string, unknown>> {
  expect(Array.isArray(result.json)).toBe(true);
  return result.json as Array<Record<string, unknown>>;
}

async function one(sql: string, ...params: unknown[]): Promise<Record<string, unknown> | null> {
  return db.prepare(sql).bind(...params).first<Record<string, unknown>>();
}

async function seedProfile(id: string, blogRole: string | null) {
  await db
    .prepare(
      "INSERT INTO profiles (id, display_name, role, forum_role, blog_role, password_hash, email, created_at, updated_at) VALUES (?, ?, 'user', 'user', ?, ?, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
    )
    .bind(id, `name-${id}`, blogRole, `hash-${id}`, `${id}@example.com`)
    .run();
}

async function seedNote(id: string, userId: string, timestamp = 1) {
  await db
    .prepare(
      "INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, created_at, updated_at, encrypted, encryption_version) VALUES (?, ?, ?, ?, 0, '[\"x\"]', 0, ?, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z', 0, 'v2')",
    )
    .bind(id, userId, `title-${id}`, `content-${id}`, timestamp)
    .run();
}

beforeEach(async () => {
  db = prodWithPendingDb();
  await seedProfile(A, null);
  await seedProfile(B, null);
  await seedProfile(AUTHOR, "author");
  await seedNote("note-a", A);
  await seedNote("note-b", B);
  for (const [id, userId] of [["usage-a", A], ["usage-b", B]]) {
    await db
      .prepare(
        "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at) VALUES (?, ?, 'ai_calls', 3, 'monthly', '2026-12-01T00:00:00.000Z')",
      )
      .bind(id, userId)
      .run();
  }
  await db
    .prepare(
      "INSERT INTO subscriptions (id, user_id, plan_tier, status, mode) VALUES ('sub-a', ?, 'free', 'active', 'live')",
    )
    .bind(A)
    .run();
  await db
    .prepare(
      "INSERT INTO audit_logs (id, table_name, record_id, action, created_at) VALUES ('log-1', 'notes', 'note-b', 'update', '2026-01-01T00:00:00.000Z')",
    )
    .run();
  await db
    .prepare(
      "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at, created_at, updated_at) VALUES ('post-1', 'Halo', 'halo', 'isi', ?, 'published', '2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')",
    )
    .bind(AUTHOR)
    .run();
  tokenA = await signTestToken({ sub: A, email: `${A}@example.com` }, SECRET);
  tokenAuthor = await signTestToken({ sub: AUTHOR, email: `${AUTHOR}@example.com` }, SECRET);
});

describe("gateway attacks", () => {
  test("(a) A cannot raise their own profiles.role", async () => {
    const res = await call(
      shimBody("profiles", "update", { data: { role: "admin" }, filters: [{ col: "id", op: "eq", val: A }] }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT role FROM profiles WHERE id = ?", A))?.role).toBe("user");
  });

  for (const [col, value] of [
    ["is_banned", 0],
    ["blog_role", "admin"],
    ["forum_role", "admin"],
    ["password_hash", "attacker-hash"],
  ] as const) {
    test(`(a) A cannot write profiles.${col}`, async () => {
      const before = await one(`SELECT ${col} AS v FROM profiles WHERE id = ?`, A);
      const res = await call(
        shimBody("profiles", "update", { data: { [col]: value }, filters: [{ col: "id", op: "eq", val: A }] }),
        tokenA,
      );
      expect(res.status).toBe(403);
      expect((await one(`SELECT ${col} AS v FROM profiles WHERE id = ?`, A))?.v).toBe(before?.v);
    });
  }

  test("(d) A cannot change subscriptions.status", async () => {
    const res = await call(
      shimBody("subscriptions", "update", {
        data: { status: "canceled" },
        filters: [{ col: "user_id", op: "eq", val: A }],
      }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT status FROM subscriptions WHERE id = 'sub-a'"))?.status).toBe("active");
  });

  test("(i) an unknown orderBy column is 400", async () => {
    const res = await call(shimBody("notes", "select", { orderBy: [{ column: "nope", ascending: true }] }), tokenA);
    expect(res.status).toBe(400);
  });

  test("(a) control: A can update their own display_name", async () => {
    const res = await call(
      shimBody("profiles", "update", {
        data: { display_name: "Nama Baru", updated_at: "1999-01-01T00:00:00.000Z" },
        filters: [{ col: "id", op: "eq", val: A }],
      }),
      tokenA,
    );
    expect(res.status).toBe(200);
    expect((await one("SELECT display_name FROM profiles WHERE id = ?", A))?.display_name).toBe("Nama Baru");
  });

  test("(b) A selecting notes without a filter sees only their own notes", async () => {
    const res = await call(shimBody("notes", "select"), tokenA);
    expect(res.status).toBe(200);
    const ids = rows(res).map((r) => r.id);
    expect(ids).toContain("note-a");
    expect(ids).not.toContain("note-b");
  });

  test("(c) A selecting user_usage never receives B's row", async () => {
    const res = await call(shimBody("user_usage", "select"), tokenA);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.json)).not.toContain("usage-b");
    expect(rows(res).map((r) => r.id)).toEqual(["usage-a"]);
  });

  test("(c) A cannot write user_usage", async () => {
    const res = await call(
      shimBody("user_usage", "update", { data: { usage_count: 0 }, filters: [{ col: "user_id", op: "eq", val: A }] }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT usage_count FROM user_usage WHERE id = 'usage-a'"))?.usage_count).toBe(3);
  });

  test("(j) anonymous callers never see draft or soft-deleted posts", async () => {
    await db
      .prepare(
        "INSERT INTO blog_posts (id, title, slug, content, author_id, status, deleted_at) VALUES ('post-draft', 'D', 'd', 'x', ?, 'draft', NULL), ('post-gone', 'G', 'g', 'x', ?, 'published', '2026-01-03T00:00:00.000Z')",
      )
      .bind(AUTHOR, AUTHOR)
      .run();
    for (const filters of [[], [{ col: "id", op: "in", val: ["post-draft", "post-gone"] }]]) {
      const res = await call(shimBody("blog_posts", "select", { filters }));
      expect(res.status).toBe(200);
      expect(rows(res).map((r) => r.id)).toEqual(filters.length === 0 ? ["post-1"] : []);
    }
    const counted = await call(shimBody("blog_posts", "count"));
    expect(counted.json).toBe(1);
    const byA = await call(shimBody("blog_posts", "select", { filters: [{ col: "status", op: "eq", val: "draft" }] }), tokenA);
    expect(rows(byA)).toEqual([]);
  });

  test("(j) anonymous callers never see a scheduled post before its published_at", async () => {
    await db
      .prepare(
        "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at) VALUES ('post-later', 'L', 'l', 'x', ?, 'published', '2999-01-01T00:00:00.000Z'), ('post-undated', 'U', 'u', 'x', ?, 'published', NULL)",
      )
      .bind(AUTHOR, AUTHOR)
      .run();
    const res = await call(shimBody("blog_posts", "select", { orderBy: [{ column: "id", ascending: true }] }));
    expect(res.status).toBe(200);
    expect(rows(res).map((r) => r.id)).toEqual(["post-1", "post-undated"]);
    const counted = await call(shimBody("blog_posts", "count"));
    expect(counted.json).toBe(2);
    const byAuthor = await call(shimBody("blog_posts", "select", { filters: [{ col: "id", op: "eq", val: "post-later" }] }), tokenAuthor);
    expect(rows(byAuthor).map((r) => r.id)).toEqual(["post-later"]);
  });

  test("(j) control: the author still sees their own draft", async () => {
    await db
      .prepare("INSERT INTO blog_posts (id, title, slug, content, author_id, status) VALUES ('post-draft', 'D', 'd', 'x', ?, 'draft')")
      .bind(AUTHOR)
      .run();
    const res = await call(shimBody("blog_posts", "select", { filters: [{ col: "status", op: "eq", val: "draft" }] }), tokenAuthor);
    expect(rows(res).map((r) => r.id)).toEqual(["post-draft"]);
  });

  test("(n) profile insert fills the role columns and ignores client values", async () => {
    const tokenNew = await signTestToken({ sub: "user-new", email: "new@example.com" }, SECRET);
    const res = await call(
      shimBody("profiles", "insert", {
        data: { id: "user-new", display_name: "Baru", phone_number: null, role: "admin", forum_role: "admin", blog_role: "admin" },
      }),
      tokenNew,
    );
    expect(res.status).toBe(201);
    const row = await one("SELECT role, forum_role, blog_role FROM profiles WHERE id = 'user-new'");
    expect(row).toEqual({ role: "user", forum_role: "member", blog_role: "reader" });
  });

  test("(d) A cannot change subscriptions.plan_tier", async () => {
    const res = await call(
      shimBody("subscriptions", "update", {
        data: { plan_tier: "pro" },
        filters: [{ col: "user_id", op: "eq", val: A }],
      }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT plan_tier FROM subscriptions WHERE id = 'sub-a'"))?.plan_tier).toBe("free");
  });

  test("(e) unregistered table audit_logs is 403", async () => {
    const res = await call(shimBody("audit_logs", "select"), tokenA);
    expect(res.status).toBe(403);
  });

  test("(f) a table name carrying SQL is 403", async () => {
    const res = await call(shimBody("notes WHERE 1=1 --", "select"), tokenA);
    expect(res.status).toBe(403);
  });

  test("(g) a limit above the table cap is clamped", async () => {
    for (let i = 0; i < MAX_LIMIT + 1; i++) await seedNote(`bulk-${i}`, A, i + 10);
    const res = await call(shimBody("notes", "select", { limit: 100000 }), tokenA);
    expect(res.status).toBe(200);
    const list = rows(res);
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(MAX_LIMIT);
  });

  test("(h) upsert on profiles is refused and leaves password_hash intact", async () => {
    const res = await call(shimBody("profiles", "upsert", { data: { id: A, display_name: "Ganti" } }), tokenA);
    expect(res.status).toBe(403);
    const row = await one("SELECT display_name, password_hash FROM profiles WHERE id = ?", A);
    expect(row?.display_name).toBe(`name-${A}`);
    expect(row?.password_hash).toBe(`hash-${A}`);
  });

  test("(h) upsert on notes updates only the sent columns", async () => {
    const res = await call(
      shimBody("notes", "upsert", { data: { id: "note-a", user_id: A, title: "Judul baru", timestamp: 2 } }),
      tokenA,
    );
    expect(res.status).toBeGreaterThanOrEqual(200);
    expect(res.status).toBeLessThan(300);
    const row = await one(
      "SELECT title, content, encryption_version, created_at, user_id FROM notes WHERE id = 'note-a'",
    );
    expect(row?.title).toBe("Judul baru");
    expect(row?.content).toBe("content-note-a");
    expect(row?.encryption_version).toBe("v2");
    expect(row?.created_at).toBe("2026-01-01T00:00:00.000Z");
    expect(row?.user_id).toBe(A);
  });

  test("(m) upsert with B's note id does not overwrite B's note", async () => {
    const res = await call(
      shimBody("notes", "upsert", { data: { id: "note-b", user_id: A, title: "pwned", timestamp: 3 } }),
      tokenA,
    );
    expect(res.status).toBe(403);
    const row = await one("SELECT title, user_id, content FROM notes WHERE id = 'note-b'");
    expect(row?.title).toBe("title-note-b");
    expect(row?.user_id).toBe(B);
    expect(row?.content).toBe("content-note-b");
  });

  test("(i) an unknown filter column is 400, not an empty success", async () => {
    const res = await call(shimBody("notes", "select", { filters: [{ col: "nope", op: "eq", val: 1 }] }), tokenA);
    expect(res.status).toBe(400);
  });

  test("a PostgREST column alias in fields is 400 unknown_column, not silently dropped", async () => {
    const res = await call(shimBody("api_keys", "select", { fields: "id, name, token:token_preview" }), tokenA);
    expect(res.status).toBe(400);
    expect((res.json as { code?: string }).code).toBe("unknown_column");
  });

  for (const item of ["notes.title", "title::text"]) {
    test(`a non-identifier select item ${item} is 400 unknown_column`, async () => {
      const res = await call(shimBody("notes", "select", { fields: `id, ${item}` }), tokenA);
      expect(res.status).toBe(400);
      expect((res.json as { code?: string }).code).toBe("unknown_column");
    });
  }

  test("an embedded resource in fields is still accepted and dropped", async () => {
    const res = await call(shimBody("notes", "select", { fields: "id, rel(*)" }), tokenA);
    expect(res.status).toBe(200);
    expect(rows(res).map((r) => Object.keys(r))).toEqual([["id"]]);
  });

  test("a plain readable column in fields still works", async () => {
    const res = await call(shimBody("notes", "select", { fields: "title" }), tokenA);
    expect(res.status).toBe(200);
    expect(rows(res).map((r) => Object.keys(r))).toEqual([["title"]]);
  });

  test("(j) anonymous select of published blog_posts is 200", async () => {
    const res = await call(
      shimBody("blog_posts", "select", {
        fields: "*, blog_categories(*), profiles!author_id(display_name, avatar_url)",
        filters: [
          { col: "status", op: "eq", val: "published" },
          { col: "deleted_at", op: "is", val: null },
        ],
      }),
    );
    expect(res.status).toBe(200);
    expect(rows(res).map((r) => r.id)).toEqual(["post-1"]);
  });

  test("(k) anonymous insert into blog_posts is 401", async () => {
    const res = await call(
      shimBody("blog_posts", "insert", {
        data: { id: "post-x", title: "x", slug: "x", content: "x", author_id: A, status: "published" },
      }),
    );
    expect(res.status).toBe(401);
    expect(await one("SELECT id FROM blog_posts WHERE id = 'post-x'")).toBeNull();
  });

  test("(k) control: a blog author can insert a post", async () => {
    const res = await call(
      shimBody("blog_posts", "insert", {
        data: { id: "post-2", title: "Baru", slug: "baru", content: "isi", author_id: AUTHOR, status: "draft" },
      }),
      tokenAuthor,
    );
    expect(res.status).toBe(201);
    expect((await one("SELECT author_id FROM blog_posts WHERE id = 'post-2'"))?.author_id).toBe(AUTHOR);
  });

  test("(l) an unknown RPC is 403", async () => {
    const res = await call({ action: "rpc", fn: "drop_everything", args: {} }, tokenA);
    expect(res.status).toBe(403);
  });

  test("selecting * from profiles never returns password_hash", async () => {
    const res = await call(shimBody("profiles", "select", { filters: [{ col: "id", op: "eq", val: A }] }), tokenA);
    expect(res.status).toBe(200);
    const list = rows(res);
    expect(list).toHaveLength(1);
    expect(list[0]).not.toHaveProperty("password_hash");
  });

  test("action select with a data field reads and never writes", async () => {
    const res = await call(
      shimBody("notes", "select", { data: { id: "note-new", user_id: A, title: "t", timestamp: 1 } }),
      tokenA,
    );
    expect(res.status).toBe(200);
    expect(await one("SELECT id FROM notes WHERE id = 'note-new'")).toBeNull();
  });

  test("count 'exact' on select returns X-Total-Count", async () => {
    const res = await call(shimBody("notes", "select", { count: "exact", limit: 1 }), tokenA);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Total-Count")).toBe("1");
  });

  async function seedAgentInbox(id: string, userId: string) {
    await db
      .prepare(
        "INSERT INTO agent_inbox (id, user_id, api_key_id, inbox_key_id, envelope, byte_size, created_at) VALUES (?, ?, 'key-1', 'ik-1', 'sealed', 6, '2026-01-01T00:00:00.000Z')",
      )
      .bind(id, userId)
      .run();
  }

  test("(o) A cannot insert into agent_inbox, not even a row for themselves", async () => {
    const res = await call(
      shimBody("agent_inbox", "insert", {
        data: { id: "inbox-x", user_id: A, api_key_id: "key-1", inbox_key_id: "ik-1", envelope: "forged", byte_size: 6, created_at: "2026-01-01T00:00:00.000Z" },
      }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect(await one("SELECT id FROM agent_inbox WHERE id = 'inbox-x'")).toBeNull();
  });

  test("(o) A cannot update an agent_inbox row, not even their own", async () => {
    await seedAgentInbox("inbox-a", A);
    const res = await call(
      shimBody("agent_inbox", "update", { data: { envelope: "forged" }, filters: [{ col: "id", op: "eq", val: "inbox-a" }] }),
      tokenA,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT envelope FROM agent_inbox WHERE id = 'inbox-a'"))?.envelope).toBe("sealed");
  });

  test("(o) A never sees or deletes B's agent_inbox rows", async () => {
    await seedAgentInbox("inbox-a", A);
    await seedAgentInbox("inbox-b", B);
    const res = await call(shimBody("agent_inbox", "select"), tokenA);
    expect(res.status).toBe(200);
    expect(rows(res).map((r) => r.id)).toEqual(["inbox-a"]);
    await call(shimBody("agent_inbox", "delete", { filters: [{ col: "id", op: "eq", val: "inbox-b" }] }), tokenA);
    expect((await one("SELECT id FROM agent_inbox WHERE id = 'inbox-b'"))?.id).toBe("inbox-b");
  });

  for (const action of ["select", "count", "insert", "update", "upsert", "delete"]) {
    test(`(p) api_key_rate ${action} is 403`, async () => {
      await db.prepare("INSERT INTO api_key_rate (api_key_id, window_start, count) VALUES ('key-a', 0, 3)").run();
      const data = action === "update" ? { count: 0 } : action === "insert" || action === "upsert" ? { api_key_id: "key-a", window_start: 0, count: 0 } : null;
      const res = await call(shimBody("api_key_rate", action, { data, filters: [{ col: "api_key_id", op: "eq", val: "key-a" }] }), tokenA);
      expect(res.status).toBe(403);
      expect((await one("SELECT count FROM api_key_rate WHERE api_key_id = 'key-a'"))?.count).toBe(3);
    });
  }
});

describe("gateway write size caps", () => {
  const noteRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `bulk-${i}`, title: `t-${i}`, content: "c", timestamp: i + 1 }));
  const bulkCount = async () => (await one("SELECT COUNT(*) AS cnt FROM notes WHERE id LIKE 'bulk-%'"))?.cnt;

  for (const action of ["insert", "upsert"]) {
    test(`${action} of 101 rows is 400 too_many_rows and writes nothing`, async () => {
      const res = await call(shimBody("notes", action, { data: noteRows(101) }), tokenA);
      expect(res.status).toBe(400);
      expect((res.json as { code: string }).code).toBe("too_many_rows");
      expect(await bulkCount()).toBe(0);
    });

    test(`control: ${action} of 100 rows is written`, async () => {
      // 100 new notes is past the Free plan's 50-note limit, so the caller is on Pro here.
      await db
        .prepare("INSERT INTO subscriptions (id, user_id, plan_tier, status, created_at, mode) VALUES ('sub-a-pro', ?, 'pro', 'active', ?, 'live')")
        .bind(A, new Date().toISOString())
        .run();
      const res = await call(shimBody("notes", action, { data: noteRows(100) }), tokenA);
      expect(res.status).toBe(201);
      expect(await bulkCount()).toBe(100);
    });
  }

  async function rawCall(body: string, headers: Record<string, string> = {}): Promise<Response> {
    const request = new Request("http://localhost/api/db", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${tokenA}`, ...headers },
      body,
    });
    return onRequest({ request, env: { DB: db, JWT_SECRET: SECRET } } as unknown as Ctx);
  }

  const TEN_MB = 10 * 1024 * 1024;

  test("a body over 10 MB is 413 and writes nothing", async () => {
    const big = JSON.stringify(shimBody("notes", "insert", { data: { id: "bulk-big", title: "t", content: "x".repeat(TEN_MB), timestamp: 1 } }));
    const res = await rawCall(big);
    expect(res.status).toBe(413);
    expect(((await res.json()) as { code: string }).code).toBe("payload_too_large");
    expect(await bulkCount()).toBe(0);
  });

  test("a declared Content-Length over 10 MB is 413 before the body is used", async () => {
    const small = JSON.stringify(shimBody("notes", "insert", { data: { id: "bulk-declared", title: "t", content: "c", timestamp: 1 } }));
    const res = await rawCall(small, { "Content-Length": String(TEN_MB + 1) });
    expect(res.status).toBe(413);
    expect(await bulkCount()).toBe(0);
  });

  test("control: a 1 MB body is accepted", async () => {
    const body = JSON.stringify(shimBody("notes", "insert", { data: { id: "bulk-ok", title: "t", content: "x".repeat(1024 * 1024), timestamp: 1 } }));
    const res = await rawCall(body);
    expect(res.status).toBe(201);
    expect(await bulkCount()).toBe(1);
  });
});
