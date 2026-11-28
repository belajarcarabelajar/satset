import { beforeEach, describe, expect, test } from "bun:test";
import type { DbPort } from "../db/port";
import { handleDb } from "../policy/gateway";
import { freshDb } from "./d1Sqlite";

const AUTHOR = "user-author";
const ADMIN = "user-admin";
const READER = "user-reader";
const POST = "post-1";
const NOW = "2026-01-01T00:00:00.000Z";

let db: DbPort;

async function exec(sql: string, ...params: unknown[]) {
  await db.prepare(sql).bind(...params).run();
}

async function tagsOf(postId: string): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT tag_id FROM blog_post_tags WHERE post_id = ? ORDER BY tag_id")
    .bind(postId)
    .all<{ tag_id: string }>();
  return results.map((r) => r.tag_id);
}

function setPostTags(actor: string, args: Record<string, unknown>) {
  return handleDb({ action: "rpc", fn: "set_post_tags", args }, { id: actor }, db);
}

beforeEach(async () => {
  db = freshDb();
  for (const [id, blogRole] of [[AUTHOR, "author"], [ADMIN, "admin"], [READER, "reader"]]) {
    await exec(
      "INSERT INTO profiles (id, display_name, role, forum_role, blog_role, password_hash, email, created_at, updated_at) VALUES (?, ?, 'user', 'member', ?, 'hash', ?, ?, ?)",
      id,
      `name-${id}`,
      blogRole,
      `${id}@example.com`,
      NOW,
      NOW,
    );
  }
  for (const id of [POST, "post-2"]) {
    await exec(
      "INSERT INTO blog_posts (id, title, slug, content, author_id, status, published_at, created_at, updated_at) VALUES (?, 'Judul', ?, 'isi', ?, 'published', ?, ?, ?)",
      id,
      id,
      AUTHOR,
      NOW,
      NOW,
      NOW,
    );
  }
  for (const id of ["tag-a", "tag-b", "tag-c"]) {
    await exec("INSERT INTO blog_tags (id, name, slug, created_at) VALUES (?, ?, ?, ?)", id, id, id, NOW);
  }
  await exec("INSERT INTO blog_post_tags (post_id, tag_id) VALUES (?, 'tag-a'), (?, 'tag-b'), ('post-2', 'tag-a')", POST, POST);
});

describe("rpc set_post_tags", () => {
  test("an author replaces the tags of a post: kept, dropped and added", async () => {
    const res = await setPostTags(AUTHOR, { p_post_id: POST, p_tag_ids: ["tag-b", "tag-c"] });
    expect(res.status).toBe(200);
    expect(await tagsOf(POST)).toEqual(["tag-b", "tag-c"]);
  });

  test("the tags of another post are untouched", async () => {
    await setPostTags(AUTHOR, { p_post_id: POST, p_tag_ids: ["tag-c"] });
    expect(await tagsOf("post-2")).toEqual(["tag-a"]);
  });

  test("a blog admin may set tags", async () => {
    const res = await setPostTags(ADMIN, { p_post_id: POST, p_tag_ids: ["tag-c"] });
    expect(res.status).toBe(200);
    expect(await tagsOf(POST)).toEqual(["tag-c"]);
  });

  test("an empty list clears the tags of the post", async () => {
    const res = await setPostTags(AUTHOR, { p_post_id: POST, p_tag_ids: [] });
    expect(res.status).toBe(200);
    expect(await tagsOf(POST)).toEqual([]);
  });

  test("a repeated tag id is stored once", async () => {
    const res = await setPostTags(AUTHOR, { p_post_id: POST, p_tag_ids: ["tag-c", "tag-c"] });
    expect(res.status).toBe(200);
    expect(await tagsOf(POST)).toEqual(["tag-c"]);
  });

  test("a user without a blog role gets 403 and nothing changes", async () => {
    const res = await setPostTags(READER, { p_post_id: POST, p_tag_ids: ["tag-c"] });
    expect(res.status).toBe(403);
    expect(await tagsOf(POST)).toEqual(["tag-a", "tag-b"]);
  });

  test("an anonymous caller gets 401 and nothing changes", async () => {
    const res = await handleDb({ action: "rpc", fn: "set_post_tags", args: { p_post_id: POST, p_tag_ids: [] } }, null, db);
    expect(res.status).toBe(401);
    expect(await tagsOf(POST)).toEqual(["tag-a", "tag-b"]);
  });

  test("an unknown tag id is not stored", async () => {
    const res = await setPostTags(AUTHOR, { p_post_id: POST, p_tag_ids: ["tag-a", "tag-ghost"] });
    expect(res.status).toBe(200);
    expect(await tagsOf(POST)).toEqual(["tag-a"]);
  });

  test("an unknown post is 404 and stores nothing", async () => {
    const res = await setPostTags(AUTHOR, { p_post_id: "post-ghost", p_tag_ids: ["tag-a"] });
    expect(res.status).toBe(404);
    expect(await tagsOf("post-ghost")).toEqual([]);
  });

  for (const [name, args] of [
    ["a missing post id", { p_tag_ids: ["tag-c"] }],
    ["tag ids that are not an array", { p_post_id: POST, p_tag_ids: "tag-c" }],
    ["a tag id that is not a string", { p_post_id: POST, p_tag_ids: ["tag-c", 7] }],
    ["more than 100 tag ids", { p_post_id: POST, p_tag_ids: Array.from({ length: 101 }, (_, i) => `tag-${i}`) }],
  ] as Array<[string, Record<string, unknown>]>) {
    test(`${name} is 400 and nothing changes`, async () => {
      const res = await setPostTags(AUTHOR, args);
      expect(res.status).toBe(400);
      expect(await tagsOf(POST)).toEqual(["tag-a", "tag-b"]);
    });
  }
});
