import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import type { DbRequest } from "../policy/types";
import { freshDb } from "./d1Sqlite";

// Team T: A is the owner (teams.owner_id and team_members role 'owner'), B a
// plain member, C belongs to no team. M is a forum moderator.
const A = "user-a";
const B = "user-b";
const C = "user-c";
const M = "user-mod";
const T = "team-t";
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

async function seedProfile(id: string, forumRole = "member", blogRole: string | null = "reader") {
  await exec(
    "INSERT INTO profiles (id, display_name, avatar_url, phone_number, encryption_salt, email, role, forum_role, blog_role, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'user', ?, ?, ?, ?, ?)",
    id,
    `name-${id}`,
    `https://img/${id}.png`,
    `0812-${id}`,
    `salt-${id}`,
    `${id}@example.com`,
    forumRole,
    blogRole,
    `hash-${id}`,
    NOW,
    NOW,
  );
}

beforeEach(async () => {
  db = freshDb();
  await seedProfile(A);
  await seedProfile(B);
  await seedProfile(C);
  await seedProfile(M, "moderator");
  await exec("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES (?, 'Tim T', ?, ?, ?)", T, A, NOW, NOW);
  for (const [id, user, role] of [["tm-a", A, "owner"], ["tm-b", B, "member"]]) {
    await exec(
      "INSERT INTO team_members (id, team_id, user_id, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
      id,
      T,
      user,
      role,
      NOW,
      NOW,
    );
  }
  await exec(
    "INSERT INTO forum_threads (id, category_id, user_id, title, content, is_pinned, is_locked, view_count, reply_count, created_at, updated_at) VALUES ('thread-1', 'cat-1', ?, 'Judul', 'Isi', 0, 0, 0, 0, ?, ?)",
    A,
    NOW,
    NOW,
  );
  await exec(
    "INSERT INTO forum_replies (id, thread_id, user_id, content, created_at, updated_at) VALUES ('reply-a', 'thread-1', ?, 'balasan A', ?, ?)",
    A,
    NOW,
    NOW,
  );
});

describe("teams", () => {
  test("C cannot read team T or its members", async () => {
    const teams = await handleDb(req("teams", "select", { filters: [{ col: "id", op: "eq", val: T }] }), as(C), db);
    expect(teams.status).toBe(200);
    expect(teams.body).toEqual([]);
    const members = await handleDb(
      req("team_members", "select", { filters: [{ col: "team_id", op: "eq", val: T }] }),
      as(C),
      db,
    );
    expect(members.status).toBe(200);
    expect(members.body).toEqual([]);
  });

  test("control: member B reads team T and its members", async () => {
    const teams = await handleDb(req("teams", "select", { filters: [{ col: "id", op: "eq", val: T }] }), as(B), db);
    expect((teams.body as Array<{ id: string }>).map((r) => r.id)).toEqual([T]);
    const members = await handleDb(
      req("team_members", "select", { filters: [{ col: "team_id", op: "eq", val: T }] }),
      as(B),
      db,
    );
    expect((members.body as unknown[]).length).toBe(2);
  });

  test("C cannot add themselves to team T", async () => {
    const res = await handleDb(req("team_members", "insert", { data: { team_id: T, user_id: C, role: "admin" } }), as(C), db);
    expect(res.status).toBe(403);
    expect(await one("SELECT id FROM team_members WHERE user_id = ?", C)).toBeNull();
  });

  test("member B cannot rename team T; owner A can", async () => {
    const byB = await handleDb(
      req("teams", "update", { data: { name: "dibajak" }, filters: [{ col: "id", op: "eq", val: T }] }),
      as(B),
      db,
    );
    expect(byB.body).toEqual({ success: true, count: 0 });
    const byA = await handleDb(
      req("teams", "update", { data: { name: "Tim Baru" }, filters: [{ col: "id", op: "eq", val: T }] }),
      as(A),
      db,
    );
    expect(byA.body).toEqual({ success: true, count: 1 });
    expect((await one("SELECT name FROM teams WHERE id = ?", T))?.name).toBe("Tim Baru");
  });
});

describe("forum", () => {
  test("B cannot delete A's reply", async () => {
    const res = await handleDb(req("forum_replies", "delete", { filters: [{ col: "id", op: "eq", val: "reply-a" }] }), as(B), db);
    expect(res.body).toEqual({ success: true, count: 0 });
    expect(await one("SELECT id FROM forum_replies WHERE id = 'reply-a'")).not.toBeNull();
  });

  test("moderator M can delete A's reply", async () => {
    const res = await handleDb(req("forum_replies", "delete", { filters: [{ col: "id", op: "eq", val: "reply-a" }] }), as(M), db);
    expect(res.body).toEqual({ success: true, count: 1 });
    expect(await one("SELECT id FROM forum_replies WHERE id = 'reply-a'")).toBeNull();
  });

  test("B becomes a moderator in D1 and can then delete A's reply", async () => {
    await exec("UPDATE profiles SET forum_role = 'moderator' WHERE id = ?", B);
    const res = await handleDb(req("forum_replies", "delete", { filters: [{ col: "id", op: "eq", val: "reply-a" }] }), as(B), db);
    expect(res.body).toEqual({ success: true, count: 1 });
  });

  test("B cannot edit A's reply", async () => {
    const res = await handleDb(
      req("forum_replies", "update", { data: { content: "diubah" }, filters: [{ col: "id", op: "eq", val: "reply-a" }] }),
      as(B),
      db,
    );
    expect(res.body).toEqual({ success: true, count: 0 });
    expect((await one("SELECT content FROM forum_replies WHERE id = 'reply-a'"))?.content).toBe("balasan A");
  });

  const updateThread = (data: Record<string, unknown>) =>
    req("forum_threads", "update", { data, filters: [{ col: "id", op: "eq", val: "thread-1" }] });

  test("owner A cannot pin their own thread", async () => {
    const res = await handleDb(updateThread({ is_pinned: true }), as(A), db);
    expect(res.status).toBe(403);
    expect((await one("SELECT is_pinned FROM forum_threads WHERE id = 'thread-1'"))?.is_pinned).toBe(0);
  });

  test("owner A cannot lock their own thread", async () => {
    const res = await handleDb(updateThread({ is_locked: true }), as(A), db);
    expect(res.status).toBe(403);
    expect((await one("SELECT is_locked FROM forum_threads WHERE id = 'thread-1'"))?.is_locked).toBe(0);
  });

  test("moderator M pins and locks A's thread", async () => {
    const res = await handleDb(updateThread({ is_pinned: true, is_locked: true }), as(M), db);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, count: 1 });
    expect(await one("SELECT is_pinned, is_locked FROM forum_threads WHERE id = 'thread-1'")).toEqual({ is_pinned: 1, is_locked: 1 });
  });

  test("owner A edits the title and content of their own thread", async () => {
    const res = await handleDb(updateThread({ title: "Judul baru", content: "Isi baru" }), as(A), db);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, count: 1 });
    expect(await one("SELECT title, content FROM forum_threads WHERE id = 'thread-1'")).toEqual({ title: "Judul baru", content: "Isi baru" });
  });

  const reply = (threadId: string) => req("forum_replies", "insert", { data: { thread_id: threadId, content: "balasan baru" } });
  const lockThread1 = () => exec("UPDATE forum_threads SET is_locked = 1 WHERE id = 'thread-1'");

  test("B cannot reply to a locked thread", async () => {
    await lockThread1();
    const res = await handleDb(reply("thread-1"), as(B), db);
    expect(res.status).toBe(403);
    expect(await one("SELECT id FROM forum_replies WHERE user_id = ?", B)).toBeNull();
  });

  test("A cannot move their reply into a locked thread", async () => {
    await exec(
      "INSERT INTO forum_threads (id, category_id, user_id, title, content, is_pinned, is_locked, view_count, reply_count, created_at, updated_at) VALUES ('thread-2', 'cat-1', ?, 'Terbuka', 'Isi', 0, 0, 0, 0, ?, ?)",
      A,
      NOW,
      NOW,
    );
    await lockThread1();
    await exec("UPDATE forum_replies SET thread_id = 'thread-2' WHERE id = 'reply-a'");
    const res = await handleDb(
      req("forum_replies", "update", { data: { thread_id: "thread-1" }, filters: [{ col: "id", op: "eq", val: "reply-a" }] }),
      as(A),
      db,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT thread_id FROM forum_replies WHERE id = 'reply-a'"))?.thread_id).toBe("thread-2");
  });

  test("control: B replies to an open thread", async () => {
    const res = await handleDb(reply("thread-1"), as(B), db);
    expect(res.status).toBe(201);
    expect(await one("SELECT thread_id FROM forum_replies WHERE user_id = ?", B)).toEqual({ thread_id: "thread-1" });
  });

  test("moderator M replies to a locked thread", async () => {
    await lockThread1();
    const res = await handleDb(reply("thread-1"), as(M), db);
    expect(res.status).toBe(201);
    expect(await one("SELECT thread_id FROM forum_replies WHERE user_id = ?", M)).toEqual({ thread_id: "thread-1" });
  });
});

describe("forum restricted categories", () => {
  beforeEach(async () => {
    for (const [id, restricted] of [["cat-1", 0], ["cat-r", 1]] as const) {
      await exec(
        "INSERT INTO forum_categories (id, name, slug, is_restricted, thread_count, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 1, ?, ?)",
        id,
        `Kategori ${id}`,
        id,
        restricted,
        NOW,
        NOW,
      );
    }
  });

  const newThread = (categoryId: string) =>
    req("forum_threads", "insert", { data: { category_id: categoryId, title: "Baru", content: "Isi baru" } });
  const moveThread1 = (categoryId: string) =>
    req("forum_threads", "update", { data: { category_id: categoryId }, filters: [{ col: "id", op: "eq", val: "thread-1" }] });
  const thread1Category = async () => (await one("SELECT category_id FROM forum_threads WHERE id = 'thread-1'"))?.category_id;

  test("A cannot create a thread in a restricted category", async () => {
    const res = await handleDb(newThread("cat-r"), as(A), db);
    expect(res.status).toBe(403);
    expect(await one("SELECT id FROM forum_threads WHERE category_id = 'cat-r'")).toBeNull();
  });

  test("A cannot move their thread into a restricted category", async () => {
    const res = await handleDb(moveThread1("cat-r"), as(A), db);
    expect(res.status).toBe(403);
    expect(await thread1Category()).toBe("cat-1");
  });

  test("control: A creates a thread in an open category", async () => {
    const res = await handleDb(newThread("cat-1"), as(A), db);
    expect(res.status).toBe(201);
    expect(await one("SELECT user_id FROM forum_threads WHERE title = 'Baru'")).toEqual({ user_id: A });
  });

  test("moderator M creates a thread in a restricted category", async () => {
    const res = await handleDb(newThread("cat-r"), as(M), db);
    expect(res.status).toBe(201);
    expect(await one("SELECT user_id FROM forum_threads WHERE category_id = 'cat-r'")).toEqual({ user_id: M });
  });

  test("moderator M moves A's thread into a restricted category", async () => {
    const res = await handleDb(moveThread1("cat-r"), as(M), db);
    expect(res.body).toEqual({ success: true, count: 1 });
    expect(await thread1Category()).toBe("cat-r");
  });
});

describe("shared_notes team", () => {
  const share = (action: "insert" | "upsert", teamId: string | null) =>
    req("shared_notes", action, {
      data: { note_id: "note-x", token: `tok-${action}`, encrypted_content: "ct", nonce: "nonce", visibility: teamId ? "team" : "public", team_id: teamId },
    });
  const sharesOf = async (user: string) =>
    (await db.prepare("SELECT team_id FROM shared_notes WHERE user_id = ?").bind(user).all<Record<string, unknown>>()).results;

  test("C cannot share a note with team T", async () => {
    const res = await handleDb(share("insert", T), as(C), db);
    expect(res.status).toBe(403);
    expect(await sharesOf(C)).toEqual([]);
  });

  test("C cannot share a note with team T through upsert", async () => {
    const res = await handleDb(share("upsert", T), as(C), db);
    expect(res.status).toBe(403);
    expect(await sharesOf(C)).toEqual([]);
  });

  test("C cannot move their share into team T", async () => {
    await exec(
      "INSERT INTO shared_notes (id, note_id, user_id, token, encrypted_content, nonce, created_at, view_count, visibility, team_id) VALUES ('share-c', 'note-c', ?, 'tok-c', 'ct', 'nonce', ?, 0, 'public', NULL)",
      C,
      NOW,
    );
    const res = await handleDb(
      req("shared_notes", "update", { data: { team_id: T, visibility: "team" }, filters: [{ col: "id", op: "eq", val: "share-c" }] }),
      as(C),
      db,
    );
    expect(res.status).toBe(403);
    expect(await sharesOf(C)).toEqual([{ team_id: null }]);
  });

  test("control: member B shares a note with team T", async () => {
    const res = await handleDb(share("insert", T), as(B), db);
    expect(res.status).toBe(201);
    expect(await sharesOf(B)).toEqual([{ team_id: T }]);
  });

  test("control: a team owner without a team_members row shares with their own team", async () => {
    await exec("INSERT INTO teams (id, name, owner_id, created_at, updated_at) VALUES ('team-u', 'Tim U', ?, ?, ?)", C, NOW, NOW);
    const res = await handleDb(share("insert", "team-u"), as(C), db);
    expect(res.status).toBe(201);
    expect(await sharesOf(C)).toEqual([{ team_id: "team-u" }]);
  });

  test("control: C shares a note without a team", async () => {
    const res = await handleDb(share("insert", null), as(C), db);
    expect(res.status).toBe(201);
    expect(await sharesOf(C)).toEqual([{ team_id: null }]);
  });
});

describe("blog", () => {
  test("a signed-in user without blog_role cannot write a post", async () => {
    const res = await handleDb(
      req("blog_posts", "insert", { data: { title: "x", slug: "x", content: "x", status: "published" } }),
      as(B),
      db,
    );
    expect(res.status).toBe(403);
    expect(await one("SELECT id FROM blog_posts WHERE slug = 'x'")).toBeNull();
  });

  // blog_post_tags carries post ids, so a public read would expose the ids of draft and
  // scheduled posts. No web client call reads it directly; only blog editors may.
  describe("blog_post_tags", () => {
    const tags = req("blog_post_tags", "select", { fields: "post_id,tag_id" });

    beforeEach(async () => {
      await exec("INSERT INTO blog_post_tags (post_id, tag_id) VALUES ('draft-post', 'tag-1')");
    });

    test("an anonymous caller cannot read post tags", async () => {
      const res = await handleDb(tags, null, db);
      expect([401, 403]).toContain(res.status);
    });

    test("a signed-in user without blog_role cannot read post tags", async () => {
      const res = await handleDb(tags, as(B), db);
      expect(res.status).toBe(403);
    });

    test("a blog author can read post tags", async () => {
      await exec("UPDATE profiles SET blog_role = 'author' WHERE id = ?", A);
      const res = await handleDb(tags, as(A), db);
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).toContain("draft-post");
    });
  });

  // The request BlogService.listByTag sends: an embedded filter on the tag link table.
  describe("posts by tag", () => {
    const byTag = (tagId: unknown, op = "eq") =>
      req("blog_posts", "select", {
        fields: "*, blog_categories(*), profiles!author_id(display_name, avatar_url), blog_post_tags!inner(tag_id)",
        count: "exact",
        filters: [
          { col: "blog_post_tags.tag_id", op, val: tagId },
          { col: "status", op: "eq", val: "published" },
          { col: "deleted_at", op: "is", val: null },
          { col: "published_at", op: "lte", val: "2026-06-01T00:00:00.000Z" },
        ],
        orderBy: [{ column: "published_at", ascending: false }],
        range: { from: 0, to: 9 },
      });
    const ids = (body: unknown) => (body as Array<{ id: string }>).map((r) => r.id).sort();

    beforeEach(async () => {
      for (const [id, status] of [["p-tagged", "published"], ["p-other", "published"], ["p-untagged", "published"], ["p-draft", "draft"]]) {
        await exec(
          "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at, created_at, updated_at) VALUES (?, 'Judul', ?, 'isi', ?, ?, ?, ?, ?)",
          id,
          id,
          A,
          status,
          NOW,
          NOW,
          NOW,
        );
      }
      await exec(
        "INSERT INTO blog_post_tags (post_id, tag_id) VALUES ('p-tagged', 'tag-1'), ('p-other', 'tag-2'), ('p-draft', 'tag-1')",
      );
    });

    test("an anonymous reader gets only the published posts carrying the tag", async () => {
      const res = await handleDb(byTag("tag-1"), null, db);
      expect(res.status).toBe(200);
      expect(ids(res.body)).toEqual(["p-tagged"]);
      expect(res.count).toBe(1);
    });

    test("a signed-in reader gets only the posts carrying the tag", async () => {
      const res = await handleDb(byTag("tag-2"), as(B), db);
      expect(res.status).toBe(200);
      expect(ids(res.body)).toEqual(["p-other"]);
      expect(res.count).toBe(1);
    });

    test("a tag no post carries gives no posts", async () => {
      const res = await handleDb(byTag("tag-none"), null, db);
      expect(res.status).toBe(200);
      expect(res.body).toEqual([]);
      expect(res.count).toBe(0);
    });

    test("count applies the tag filter", async () => {
      const res = await handleDb(req("blog_posts", "count", { filters: [{ col: "blog_post_tags.tag_id", op: "eq", val: "tag-1" }] }), null, db);
      expect(res.body).toBe(1);
    });

    test("an operator other than eq or in on the tag filter is 400, not ignored", async () => {
      const res = await handleDb(byTag("tag-1", "neq"), null, db);
      expect(res.status).toBe(400);
    });

    test("control: another embedded column is still ignored on reads", async () => {
      const res = await handleDb(
        req("blog_posts", "select", { fields: "id", filters: [{ col: "blog_categories.slug", op: "eq", val: "nope" }] }),
        null,
        db,
      );
      expect(res.status).toBe(200);
      expect(ids(res.body)).toEqual(["p-other", "p-tagged", "p-untagged"]);
    });

    test("control: the tag filter on an update is still 400", async () => {
      await exec("UPDATE profiles SET blog_role = 'author' WHERE id = ?", A);
      const res = await handleDb(
        req("blog_posts", "update", { data: { title: "x" }, filters: [{ col: "blog_post_tags.tag_id", op: "eq", val: "tag-1" }] }),
        as(A),
        db,
      );
      expect(res.status).toBe(400);
      expect((await one("SELECT title FROM blog_posts WHERE id = 'p-tagged'"))?.title).toBe("Judul");
    });
  });
});

describe("user_stats leaderboard", () => {
  beforeEach(async () => {
    for (const [id, user, xp] of [["stats-a", A, 50], ["stats-b", B, 10]] as const) {
      await exec(
        "INSERT INTO user_stats (id, user_id, display_name, total_xp, streak_days, last_active_at) VALUES (?, ?, ?, ?, 1, ?)",
        id,
        user,
        `name-${user}`,
        xp,
        NOW,
      );
    }
  });

  // Same shape as Community.tsx: select * ordered by a stat, then last_active_at, limit 50.
  const leaderboard = req("user_stats", "select", {
    orderBy: [
      { column: "total_xp", ascending: false },
      { column: "last_active_at", ascending: false },
    ],
    limit: 50,
  });

  test("B reads A's row in the leaderboard", async () => {
    const res = await handleDb(leaderboard, as(B), db);
    expect(res.status).toBe(200);
    expect((res.body as Array<{ user_id: string }>).map((r) => r.user_id)).toEqual([A, B]);
  });

  test("an anonymous caller cannot read the leaderboard", async () => {
    const res = await handleDb(leaderboard, null, db);
    expect([401, 403]).toContain(res.status);
  });

  test("B cannot update A's row", async () => {
    const res = await handleDb(
      req("user_stats", "update", { data: { total_xp: 9999 }, filters: [{ col: "user_id", op: "eq", val: A }] }),
      as(B),
      db,
    );
    expect(res.status).toBe(403);
    expect((await one("SELECT total_xp FROM user_stats WHERE id = 'stats-a'"))?.total_xp).toBe(50);
  });
});

describe("profiles", () => {
  test("B reads A's display_name and avatar_url", async () => {
    const res = await handleDb(
      req("profiles", "select", { fields: "id, display_name, avatar_url", filters: [{ col: "id", op: "in", val: [A] }] }),
      as(B),
      db,
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ id: A, display_name: `name-${A}`, avatar_url: `https://img/${A}.png` }]);
  });

  for (const col of ["email", "phone_number", "encryption_salt", "role"]) {
    test(`B cannot read A's ${col}`, async () => {
      for (const fields of [col, `id, display_name, ${col}`, "*"]) {
        const res = await handleDb(
          req("profiles", "select", { fields, filters: [{ col: "id", op: "eq", val: A }] }),
          as(B),
          db,
        );
        expect(JSON.stringify(res.body)).not.toContain(`${A}`);
      }
      const filtered = await handleDb(
        req("profiles", "select", { fields: "id", filters: [{ col, op: "neq", val: "zzz" }] }),
        as(B),
        db,
      );
      expect(JSON.stringify(filtered.body)).not.toContain(A);
    });
  }

  test("control: A reads their own email and salt", async () => {
    const res = await handleDb(req("profiles", "select", { filters: [{ col: "id", op: "eq", val: A }] }), as(A), db);
    const [row] = res.body as Array<Record<string, unknown>>;
    expect(row.email).toBe(`${A}@example.com`);
    expect(row.encryption_salt).toBe(`salt-${A}`);
  });
});
