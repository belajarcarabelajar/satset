import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onRequest } from "../../functions/api/storage/[[path]]";
import { runFixStorageMime } from "../../scripts/db/fix-storage-mime";
import type { DbPort } from "../db/port";
import { execSqlFile, prodWithPendingDb } from "./d1Sqlite";
import { signTestToken } from "./token";

const SECRET = "test";
const ORIGIN = "https://satset.test";
const MAX_BYTES = 5 * 1024 * 1024;

const USER_A = "user-a";
const USER_B = "user-b";
const AUTHOR = "user-author";

// A real 1x1 PNG, so magic-byte detection sees a complete file.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

let db: DbPort;
let env: { DB: DbPort; JWT_SECRET?: string };
let tokenA: string;
let tokenAuthor: string;

function call(request: Request, callEnv: object = env): Promise<Response> {
  return onRequest({ request, env: callEnv, params: {} } as never) as Promise<Response>;
}

function bearer(token?: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function upload(bucket: string, path: string, body: BlobPart, type: string, token?: string, callEnv?: object) {
  const form = new FormData();
  form.append("file", new Blob([body], { type }), "upload");
  form.append("path", path);
  const request = new Request(`${ORIGIN}/api/storage/${bucket}`, { method: "POST", body: form, headers: bearer(token) });
  return call(request, callEnv);
}

function remove(bucket: string, paths: string[], token?: string) {
  return call(
    new Request(`${ORIGIN}/api/storage/${bucket}`, {
      method: "DELETE",
      body: JSON.stringify({ paths }),
      headers: { "Content-Type": "application/json", ...bearer(token) },
    }),
  );
}

function get(bucket: string, path: string) {
  return call(new Request(`${ORIGIN}/api/storage/${bucket}/${path}`));
}

async function seedFile(bucket: string, path: string, content: Uint8Array, contentType: string) {
  await db
    .prepare("INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, ?)")
    .bind(bucket, path, content, contentType)
    .run();
}

async function fileExists(bucket: string, path: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS hit FROM storage WHERE bucket = ? AND path = ?").bind(bucket, path).first();
  return row !== null;
}

async function rowCount(bucket: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS total FROM storage WHERE bucket = ?").bind(bucket).first<{ total: number }>();
  return row?.total ?? 0;
}

async function seedProfile(id: string, blogRole: string | null) {
  await db
    .prepare("INSERT INTO profiles (id, forum_role, role, blog_role) VALUES (?, 'member', 'user', ?)")
    .bind(id, blogRole)
    .run();
}

beforeAll(async () => {
  tokenA = await signTestToken({ sub: USER_A }, SECRET);
  tokenAuthor = await signTestToken({ sub: AUTHOR }, SECRET);
});

beforeEach(async () => {
  db = prodWithPendingDb();
  env = { DB: db, JWT_SECRET: SECRET };
  await seedProfile(USER_A, null);
  await seedProfile(USER_B, null);
  await seedProfile(AUTHOR, "author");
});

describe("storage upload", () => {
  it("(a) rejects an upload without a token with 401", async () => {
    const res = await upload("avatars", `${USER_A}/me.png`, PNG, "image/png");
    expect(res.status).toBe(401);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await fileExists("avatars", `${USER_A}/me.png`)).toBe(false);
  });

  it("(b) rejects a file of 5 MB plus one byte with 413", async () => {
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set(PNG);
    const res = await upload("avatars", "big.png", big, "image/png", tokenA);
    expect(res.status).toBe(413);
    expect(await rowCount("avatars")).toBe(0);
  });

  it("accepts a file of exactly 5 MB", async () => {
    const edge = new Uint8Array(MAX_BYTES);
    edge.set(PNG);
    const res = await upload("avatars", "edge.png", edge, "image/png", tokenA);
    expect(res.status).toBe(201);
  });

  it("(c) rejects HTML sent as text/html with 415", async () => {
    const html = "<html><script>alert(1)</script></html>";
    const res = await upload("avatars", "x.html", html, "text/html", tokenA);
    expect(res.status).toBe(415);
    expect(await rowCount("avatars")).toBe(0);
  });

  it("rejects HTML that claims to be image/png with 415", async () => {
    const res = await upload("avatars", "fake.png", "<html></html>", "image/png", tokenA);
    expect(res.status).toBe(415);
  });

  it("(d) rejects A writing into B's avatar prefix with 403", async () => {
    const res = await upload("avatars", `${USER_B}/x.png`, PNG, "image/png", tokenA);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", `${USER_B}/x.png`)).toBe(false);
  });

  it("rejects A writing into B's forum attachment prefix with 403", async () => {
    const res = await upload("forum-attachments", `${USER_B}/1_x.png`, PNG, "image/png", tokenA);
    expect(res.status).toBe(403);
  });

  it("lets A upload a forum attachment by file name", async () => {
    const res = await upload("forum-attachments", "1_x.png", PNG, "image/png", tokenA);
    expect(res.status).toBe(201);
  });

  it("(e) rejects a user without blog_role writing blog-images with 403", async () => {
    const res = await upload("blog-images", "covers/x.png", PNG, "image/png", tokenA);
    expect(res.status).toBe(403);
    expect(await fileExists("blog-images", "covers/x.png")).toBe(false);
  });

  it("lets a blog author write blog-images", async () => {
    const res = await upload("blog-images", "covers/x.png", PNG, "image/png", tokenAuthor);
    expect(res.status).toBe(201);
  });

  it("rejects a path containing .. with 400", async () => {
    const res = await upload("avatars", `${USER_A}/../${USER_B}/x.png`, PNG, "image/png", tokenA);
    expect(res.status).toBe(400);
    expect(await fileExists("avatars", `${USER_A}/../${USER_B}/x.png`)).toBe(false);
  });

  it("rejects writes to an unknown bucket with 403", async () => {
    const res = await upload("other", `${USER_A}/x.png`, PNG, "image/png", tokenA);
    expect(res.status).toBe(403);
  });

  it("stores the type from magic bytes, not from the client header", async () => {
    const res = await upload("avatars", "me.png", PNG, "text/html", tokenA);
    expect(res.status).toBe(201);
    const { path } = (await res.json()) as { path: string };
    const row = await db
      .prepare("SELECT content_type FROM storage WHERE bucket = ? AND path = ?")
      .bind("avatars", path)
      .first<{ content_type: string }>();
    expect(row?.content_type).toBe("image/png");
  });

  it("answers 500 with missing_jwt_secret when JWT_SECRET is unset", async () => {
    const res = await upload("avatars", `${USER_A}/me.png`, PNG, "image/png", tokenA, { DB: db });
    expect(res.status).toBe(500);
    expect(((await res.json()) as { code: string }).code).toBe("missing_jwt_secret");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("storage read", () => {
  it("(f) serves a public blog image with nosniff and its magic-byte type", async () => {
    await seedFile("blog-images", "covers/x.png", PNG, "application/octet-stream");
    const res = await get("blog-images", "covers/x.png");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
  });

  it("serves an avatar to an anonymous reader, as <img src> sends no token", async () => {
    await seedFile("avatars", `${USER_B}/me.png`, PNG, "image/png");
    const res = await get("avatars", `${USER_B}/me.png`);
    expect(res.status).toBe(200);
  });

  it("never serves a legacy text/html row as HTML", async () => {
    await seedFile("avatars", `${USER_B}/x.html`, new TextEncoder().encode("<script>alert(1)</script>"), "text/html");
    const res = await get("avatars", `${USER_B}/x.html`);
    expect(res.headers.get("Content-Type")).not.toContain("html");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });

  it("answers 404 with nosniff for a missing file", async () => {
    const res = await get("avatars", `${USER_B}/none.png`);
    expect(res.status).toBe(404);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
  });
});

describe("storage delete", () => {
  it("(g) rejects A deleting B's file with 403 and keeps the file", async () => {
    await seedFile("avatars", `${USER_B}/me.png`, PNG, "image/png");
    const res = await remove("avatars", [`${USER_B}/me.png`], tokenA);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", `${USER_B}/me.png`)).toBe(true);
  });

  it("rejects the whole batch when one path belongs to someone else", async () => {
    await seedFile("avatars", `${USER_A}/me.png`, PNG, "image/png");
    await seedFile("avatars", `${USER_B}/me.png`, PNG, "image/png");
    const res = await remove("avatars", [`${USER_A}/me.png`, `${USER_B}/me.png`], tokenA);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", `${USER_A}/me.png`)).toBe(true);
  });

  it("rejects a delete without a token with 401", async () => {
    await seedFile("avatars", `${USER_A}/me.png`, PNG, "image/png");
    const res = await remove("avatars", [`${USER_A}/me.png`]);
    expect(res.status).toBe(401);
    expect(await fileExists("avatars", `${USER_A}/me.png`)).toBe(true);
  });

  it("lets A delete A's own file", async () => {
    await seedFile("avatars", `${USER_A}/me.png`, PNG, "image/png");
    const res = await remove("avatars", [`${USER_A}/me.png`], tokenA);
    expect(res.status).toBe(200);
    expect(await fileExists("avatars", `${USER_A}/me.png`)).toBe(false);
  });
});

describe("fix-storage-mime script", () => {
  const LEGACY_TEXT = new TextEncoder().encode("[object ArrayBuffer]");

  async function contentTypeOf(bucket: string, path: string): Promise<string | undefined> {
    const row = await db
      .prepare("SELECT content_type FROM storage WHERE bucket = ? AND path = ?")
      .bind(bucket, path)
      .first<{ content_type: string }>();
    return row?.content_type;
  }

  beforeEach(async () => {
    await seedFile("blog-images", "covers/a.png", PNG, "application/octet-stream");
    await seedFile("avatars", `${USER_A}/broken.png`, LEGACY_TEXT, "application/octet-stream");
    await seedFile("avatars", `${USER_B}/ok.png`, PNG, "image/png");
  });

  it("dry-run prints each octet-stream row with its detected type and writes nothing", async () => {
    const lines: string[] = [];
    const result = await runFixStorageMime(db, { apply: false, log: (line) => lines.push(line) });
    expect(lines).toContain("blog-images/covers/a.png\timage/png");
    expect(lines).toContain(`avatars/${USER_A}/broken.png\tunknown`);
    expect(lines.some((line) => line.includes(`${USER_B}/ok.png`))).toBe(false);
    expect(result.updated).toBe(0);
    expect(await contentTypeOf("blog-images", "covers/a.png")).toBe("application/octet-stream");
  });

  it("--apply sets content_type for detected images only and leaves the bytes alone", async () => {
    const result = await runFixStorageMime(db, { apply: true, log: () => {} });
    expect(result.updated).toBe(1);
    expect(await contentTypeOf("blog-images", "covers/a.png")).toBe("image/png");
    expect(await contentTypeOf("avatars", `${USER_A}/broken.png`)).toBe("application/octet-stream");
    const res = await get("blog-images", "covers/a.png");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
  });

  it("runs from the command line against a local SQLite file, dry-run by default", () => {
    const dir = mkdtempSync(join(tmpdir(), "satset-storage-mime-"));
    try {
      const file = join(dir, "local.sqlite");
      const local = new Database(file);
      execSqlFile(local, join(import.meta.dir, "prod-schema.sql"));
      local.query("INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, ?)").run(
        "blog-images",
        "covers/a.png",
        PNG,
        "application/octet-stream",
      );
      local.close();

      const script = join(import.meta.dir, "..", "..", "scripts", "db", "fix-storage-mime.ts");
      const run = Bun.spawnSync([process.execPath, script, "--sqlite", file]);
      expect(run.exitCode).toBe(0);
      expect(run.stdout.toString()).toContain("blog-images/covers/a.png\timage/png");

      const typeInFile = () => {
        const check = new Database(file, { readonly: true });
        const row = check.query("SELECT content_type FROM storage").get() as { content_type: string };
        check.close();
        return row.content_type;
      };
      expect(typeInFile()).toBe("application/octet-stream");

      const applied = Bun.spawnSync([process.execPath, script, "--sqlite", file, "--apply"]);
      expect(applied.exitCode).toBe(0);
      expect(typeInFile()).toBe("image/png");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// Contract with the browser shim: callers pass an ArrayBuffer, and FormData.append
// turns any non-Blob value into the string "[object ArrayBuffer]".
describe("client shim upload", () => {
  const originalFetch = globalThis.fetch;
  const globals = globalThis as Record<string, unknown>;
  let api: typeof import("../../apps/web/src/api/client").api;
  let session: string | null = null;

  beforeAll(async () => {
    globals.localStorage = {
      getItem: () => session,
      setItem: (_key: string, value: string) => {
        session = value;
      },
      removeItem: () => {
        session = null;
      },
    };
    globals.window = { location: { origin: ORIGIN } };
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) =>
      call(new Request(new URL(String(input), ORIGIN), init))) as typeof fetch;
    ({ api } = await import("../../apps/web/src/api/client"));
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
    delete globals.localStorage;
    delete globals.window;
  });

  it("uploads an ArrayBuffer avatar whose bytes come back unchanged", async () => {
    session = JSON.stringify({ access_token: tokenA, user: { id: USER_A } });
    const { data, error } = await api.storage
      .from("avatars")
      .upload("me.png", PNG.slice().buffer, { contentType: "image/png", upsert: true });
    expect(error).toBeNull();
    const res = await get("avatars", (data as { path: string }).path);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
  });
});
