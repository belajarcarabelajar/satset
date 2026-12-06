import { beforeEach, describe, expect, it } from "bun:test";
import type { AuthUser } from "../auth/jwt";
import type { DbPort } from "../db/port";
import { handleStorage } from "../storage/handler";
import { freshDb } from "./d1Sqlite";

const ORIGIN = "https://satset.test";
const USER_A = "user-a";
const AUTHOR = "user-author";
const SECRET = "test";

let db: DbPort;

function actor(id: string): AuthUser {
  return { id } as AuthUser;
}

function remove(bucket: string, paths: string[], user: string, port: DbPort = db): Promise<Response> {
  const request = new Request(`${ORIGIN}/api/storage/${bucket}`, {
    method: "DELETE",
    body: JSON.stringify({ paths }),
    headers: { "Content-Type": "application/json" },
  });
  return handleStorage(request, actor(user), port, SECRET);
}

function ownedPaths(count: number): string[] {
  return Array.from({ length: count }, (_, index) => `${USER_A}/file-${index}.png`);
}

async function seedFiles(bucket: string, paths: string[]): Promise<void> {
  for (const path of paths) {
    await db
      .prepare("INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, 'image/png')")
      .bind(bucket, path, new Uint8Array([1]))
      .run();
  }
}

async function countFiles(bucket: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS total FROM storage WHERE bucket = ?").bind(bucket).first<{ total: number }>();
  return row?.total ?? 0;
}

beforeEach(async () => {
  db = freshDb();
  await db.prepare("INSERT INTO profiles (id, forum_role, role, blog_role) VALUES (?, 'member', 'user', 'author')").bind(AUTHOR).run();
});

describe("storage DELETE path cap", () => {
  it("refuses 101 paths with 400 too_many_paths", async () => {
    const paths = ownedPaths(101);
    await seedFiles("avatars", paths);

    const response = await remove("avatars", paths, USER_A);

    expect(response.status).toBe(400);
    expect(((await response.json()) as { code: string }).code).toBe("too_many_paths");
  });

  it("deletes nothing when 101 paths are refused", async () => {
    const paths = ownedPaths(101);
    await seedFiles("avatars", paths);

    await remove("avatars", paths, USER_A);

    expect(await countFiles("avatars")).toBe(101);
  });

  it("refuses 101 paths before any query", async () => {
    let prepared = 0;
    const counting: DbPort = {
      prepare(sql) {
        prepared += 1;
        return db.prepare(sql);
      },
    };
    // blog-images checks the role with one query per path, so the cap must come first.
    const paths = Array.from({ length: 101 }, (_, index) => `post/image-${index}.png`);

    const response = await remove("blog-images", paths, AUTHOR, counting);

    expect(response.status).toBe(400);
    expect(prepared).toBe(0);
  });

  it("still deletes 100 owned paths", async () => {
    const paths = ownedPaths(100);
    await seedFiles("avatars", paths);

    const response = await remove("avatars", paths, USER_A);

    expect(response.status).toBe(200);
    expect(await countFiles("avatars")).toBe(0);
  });
});
