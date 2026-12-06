import { beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { onRequest } from "../../functions/api/storage/[[path]]";
import type { AuthUser } from "../auth/jwt";
import type { DbPort } from "../db/port";
import { handleStorage } from "../storage/handler";
import { freshDb } from "./d1Sqlite";
import { signTestToken } from "./token";

const ORIGIN = "https://satset.test";
const SECRET = "owner-key-test-secret";
const USER_A = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
const SIGNED_KEY = /^[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{22}\/a\.png$/;

// A real 1x1 PNG, so magic-byte detection sees a complete file.
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);

let db: DbPort;

function actor(id: string): AuthUser {
  return { id } as AuthUser;
}

function uploadRequest(bucket: string, path: string): Request {
  const form = new FormData();
  form.append("file", new Blob([PNG], { type: "image/png" }), "upload");
  form.append("path", path);
  return new Request(`${ORIGIN}/api/storage/${bucket}`, { method: "POST", body: form });
}

// null stands for "no secret": an undefined argument would pick up the default.
function upload(bucket: string, path: string, user: string, secret: string | null = SECRET): Promise<Response> {
  return handleStorage(uploadRequest(bucket, path), actor(user), db, secret ?? undefined);
}

function remove(bucket: string, paths: string[], user: string, secret: string | null = SECRET): Promise<Response> {
  const request = new Request(`${ORIGIN}/api/storage/${bucket}`, {
    method: "DELETE",
    body: JSON.stringify({ paths }),
    headers: { "Content-Type": "application/json" },
  });
  return handleStorage(request, actor(user), db, secret ?? undefined);
}

function get(url: string): Promise<Response> {
  return handleStorage(new Request(url), null, db, SECRET);
}

async function uploadedPath(bucket: string, user: string, name = "a.png"): Promise<string> {
  const res = await upload(bucket, name, user);
  expect(res.status).toBe(201);
  return ((await res.json()) as { path: string }).path;
}

async function fileExists(bucket: string, path: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS hit FROM storage WHERE bucket = ? AND path = ?").bind(bucket, path).first();
  return row !== null;
}

async function countFiles(bucket: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS total FROM storage WHERE bucket = ?").bind(bucket).first<{ total: number }>();
  return row?.total ?? 0;
}

async function seedFile(bucket: string, path: string): Promise<void> {
  await db
    .prepare("INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, 'image/png')")
    .bind(bucket, path, PNG)
    .run();
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function hmac(key: Uint8Array, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}

// Written from the contract text (K, nonce, tag), not from the handler, so a drift in either shows up here.
async function specTag(secret: string, userId: string, nonce: string): Promise<string> {
  const k = await hmac(new TextEncoder().encode(secret), "satset/storage-owner/v1");
  return base64url((await hmac(k, `${userId}:${nonce}`)).slice(0, 16));
}

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

// 16 bytes take 22 base64url chars; the last char carries 2 data bits and 4 unused ones,
// so flipping its lowest bit gives a different string that decodes to the same bytes.
function aliasLastChar(value: string): string {
  const index = B64URL.indexOf(value.at(-1) ?? "");
  return value.slice(0, -1) + B64URL[index ^ 1];
}

function decodeB64url(value: string): Uint8Array {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
}

function flipLastChar(value: string): string {
  const last = value.at(-1);
  return value.slice(0, -1) + (last === "A" ? "B" : "A");
}

beforeEach(() => {
  db = freshDb();
});

describe("signed owner keys in avatars", () => {
  it("stores an upload under <nonce>.<tag>/<name> without the user id and serves it back", async () => {
    const res = await upload("avatars", "a.png", USER_A);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { path: string; url: string };
    expect(body.path).toMatch(SIGNED_KEY);
    expect(body.path).not.toContain(USER_A);
    expect(body.url).toBe(`${ORIGIN}/api/storage/avatars/${body.path}`);

    const read = await get(body.url);
    expect(read.status).toBe(200);
    expect(new Uint8Array(await read.arrayBuffer())).toEqual(PNG);
  });

  it("derives the tag as the contract states: HMAC(K, id:nonce) truncated to 16 bytes", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const [nonce, tag] = path.split("/")[0].split(".");
    expect(tag).toBe(await specTag(SECRET, USER_A, nonce));
  });

  it("gives two uploads of the same name different keys", async () => {
    const first = await uploadedPath("avatars", USER_A);
    const second = await uploadedPath("avatars", USER_A);
    expect(first).not.toBe(second);
    expect(await countFiles("avatars")).toBe(2);
  });

  it("lets the uploader delete the returned key", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const res = await remove("avatars", [path], USER_A);
    expect(res.status).toBe(200);
    expect(await fileExists("avatars", path)).toBe(false);
  });

  it("refuses another user's delete of the returned key with 403 and keeps the row", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const res = await remove("avatars", [path], USER_B);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", path)).toBe(true);
  });

  it("refuses a key whose tag was computed for another user", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const nonce = path.split(".")[0];
    const forged = `${nonce}.${await specTag(SECRET, USER_B, nonce)}/a.png`;
    await seedFile("avatars", forged);
    const res = await remove("avatars", [forged], USER_A);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", forged)).toBe(true);
  });

  it("refuses a key with one flipped tag character", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const [segment, name] = path.split("/");
    const tampered = `${flipLastChar(segment)}/${name}`;
    await seedFile("avatars", tampered);
    const res = await remove("avatars", [tampered], USER_A);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", tampered)).toBe(true);
  });

  it("refuses a key whose last tag character is an alias that decodes to the same bytes", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const [segment, name] = path.split("/");
    const [nonce, tag] = segment.split(".");
    const alias = aliasLastChar(tag);
    expect(alias).not.toBe(tag);
    expect(decodeB64url(alias)).toEqual(decodeB64url(tag));
    const tampered = `${nonce}.${alias}/${name}`;
    await seedFile("avatars", tampered);
    const res = await remove("avatars", [tampered], USER_A);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", tampered)).toBe(true);
  });

  it("refuses a signed key with no file segment", async () => {
    const path = await uploadedPath("avatars", USER_A);
    const segment = path.split("/")[0];
    const res = await remove("avatars", [segment], USER_A);
    expect(res.status).toBe(403);
  });

  it("refuses an upload named <own id>/a.png with 403 and stores nothing", async () => {
    const res = await upload("avatars", `${USER_A}/a.png`, USER_A);
    expect(res.status).toBe(403);
    expect(((await res.json()) as { code: string }).code).toBe("forbidden");
    expect(await countFiles("avatars")).toBe(0);
  });

  it("refuses an upload named x/a.png with 403 and stores nothing", async () => {
    const res = await upload("avatars", "x/a.png", USER_A);
    expect(res.status).toBe(403);
    expect(await countFiles("avatars")).toBe(0);
  });
});

describe("legacy <uid>/ keys", () => {
  it("still serves a legacy row", async () => {
    await seedFile("avatars", `${USER_A}/old.png`);
    const res = await get(`${ORIGIN}/api/storage/avatars/${USER_A}/old.png`);
    expect(res.status).toBe(200);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PNG);
  });

  it("lets the owner delete a legacy row", async () => {
    await seedFile("avatars", `${USER_A}/old.png`);
    const res = await remove("avatars", [`${USER_A}/old.png`], USER_A);
    expect(res.status).toBe(200);
    expect(await fileExists("avatars", `${USER_A}/old.png`)).toBe(false);
  });

  it("refuses another user's delete of a legacy row with 403", async () => {
    await seedFile("avatars", `${USER_A}/old.png`);
    const res = await remove("avatars", [`${USER_A}/old.png`], USER_B);
    expect(res.status).toBe(403);
    expect(await fileExists("avatars", `${USER_A}/old.png`)).toBe(true);
  });
});

describe("missing secret", () => {
  it("answers an upload with 500 misconfigured and stores nothing", async () => {
    const res = await upload("avatars", "a.png", USER_A, null);
    expect(res.status).toBe(500);
    expect(((await res.json()) as { code: string }).code).toBe("misconfigured");
    expect(await countFiles("avatars")).toBe(0);
  });

  it("answers a delete with 500 misconfigured and deletes nothing", async () => {
    await seedFile("avatars", `${USER_A}/old.png`);
    const res = await remove("avatars", [`${USER_A}/old.png`], USER_A, null);
    expect(res.status).toBe(500);
    expect(((await res.json()) as { code: string }).code).toBe("misconfigured");
    expect(await fileExists("avatars", `${USER_A}/old.png`)).toBe(true);
  });
});

describe("signed owner keys in forum-attachments", () => {
  it("stores an upload under a signed key that the uploader can delete", async () => {
    const res = await upload("forum-attachments", "a.png", USER_A);
    expect(res.status).toBe(201);
    const { path } = (await res.json()) as { path: string };
    expect(path).toMatch(SIGNED_KEY);
    expect(path).not.toContain(USER_A);

    const removed = await remove("forum-attachments", [path], USER_A);
    expect(removed.status).toBe(200);
    expect(await fileExists("forum-attachments", path)).toBe(false);
  });
});

describe("Pages wrapper", () => {
  let token: string;

  beforeAll(async () => {
    token = await signTestToken({ sub: USER_A }, SECRET);
  });

  it("signs keys with env.JWT_SECRET", async () => {
    const form = new FormData();
    form.append("file", new Blob([PNG], { type: "image/png" }), "upload");
    form.append("path", "a.png");
    const request = new Request(`${ORIGIN}/api/storage/avatars`, {
      method: "POST",
      body: form,
      headers: { Authorization: `Bearer ${token}` },
    });
    const res = (await onRequest({ request, env: { DB: db, JWT_SECRET: SECRET }, params: {} } as never)) as Response;
    expect(res.status).toBe(201);
    const { path } = (await res.json()) as { path: string };
    expect(path).toMatch(SIGNED_KEY);
    const [nonce, tag] = path.split("/")[0].split(".");
    expect(tag).toBe(await specTag(SECRET, USER_A, nonce));
  });
});
