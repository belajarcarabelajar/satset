// Image storage behind /api/storage/<bucket>/<path>, kept as BLOB rows in D1.
// Reads stay public because the client renders them with <img src>, which sends no token.
import type { AuthUser } from "../auth/jwt";
import type { DbPort } from "../db/port";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_DELETE_PATHS = 100;
// Multipart boundaries and the `path` field travel with the file bytes.
const MULTIPART_HEADROOM = 64 * 1024;

const OWNER_BUCKETS = new Set(["avatars", "forum-attachments"]);
const BLOG_BUCKET = "blog-images";
const BLOG_WRITER_ROLES = new Set(["author", "admin"]);

export type ImageType = "image/png" | "image/jpeg" | "image/gif" | "image/webp";

function startsWith(bytes: Uint8Array, prefix: number[], offset = 0): boolean {
  if (bytes.length < offset + prefix.length) return false;
  return prefix.every((value, index) => bytes[offset + index] === value);
}

export function detectImageType(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) || startsWith(bytes, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])) {
    return "image/gif";
  }
  // RIFF alone also matches WAV and AVI; WebP carries "WEBP" at offset 8.
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

// Rows written by earlier versions hold the bytes as a D1 number array, a JSON-ish
// object, a comma-separated string, or base64 text. All of them decode to raw bytes here.
export function decodeStoredContent(content: unknown): Uint8Array {
  let bytes: Uint8Array;
  if (content instanceof Uint8Array) {
    bytes = content;
  } else if (content instanceof ArrayBuffer) {
    bytes = new Uint8Array(content);
  } else if (Array.isArray(content)) {
    bytes = new Uint8Array(content);
  } else if (typeof content === "string") {
    bytes = new TextEncoder().encode(content);
  } else if (content && typeof content === "object") {
    bytes = new Uint8Array(Object.values(content as Record<string, number>));
  } else {
    return new Uint8Array(0);
  }

  const rawStr = new TextDecoder().decode(bytes).trim();
  const str = rawStr.replace(/,\s*$/, "");

  if (/^\d{1,3}(?:\s*,\s*\d{1,3})*$/.test(str) && str.includes(",")) {
    const nums = str
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => !isNaN(n) && n >= 0 && n <= 255);
    return new Uint8Array(nums);
  }

  if (typeof content === "string" && !rawStr.includes(",")) {
    try {
      const binaryString = atob(rawStr);
      const decoded = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) decoded[i] = binaryString.charCodeAt(i);
      return decoded;
    } catch {
      // Not base64: the text itself is the content.
    }
  }

  return bytes;
}

export function withNosniff(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function fail(status: number, code: string, error: string): Response {
  return json(status, { error, code });
}

function hasDotDot(path: string): boolean {
  if (path.includes("..")) return true;
  try {
    return decodeURIComponent(path).includes("..");
  } catch {
    // Malformed percent-encoding cannot name a stored file either.
    return true;
  }
}

// Owner keys are "<nonce>.<tag>/<name>": the tag proves ownership without putting the
// user id in a public URL. Each half is 16 bytes as unpadded base64url (22 chars).
const OWNER_KEY_CONTEXT = "satset/storage-owner/v1";
const OWNER_SEGMENT = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/;

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

async function hmacSha256(key: Uint8Array<ArrayBuffer>, message: string): Promise<Uint8Array<ArrayBuffer>> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}

async function ownerTag(secret: string, userId: string, nonce: string): Promise<string> {
  const derived = await hmacSha256(new TextEncoder().encode(secret), OWNER_KEY_CONTEXT);
  return base64url((await hmacSha256(derived, `${userId}:${nonce}`)).slice(0, 16));
}

async function newOwnerSegment(secret: string, userId: string): Promise<string> {
  const nonce = base64url(crypto.getRandomValues(new Uint8Array(16)));
  return `${nonce}.${await ownerTag(secret, userId, nonce)}`;
}

// Compares the text, not the decoded bytes: the last base64url char carries unused
// bits, so two different strings can decode to the same tag.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function ownsKey(secret: string, actor: AuthUser, path: string): Promise<boolean> {
  const segments = path.split("/");
  if (segments.length < 2 || segments.some((segment) => segment === "")) return false;
  // Keys written before signed keys keep their "<uid>/" prefix and stay deletable by that user.
  if (segments[0] === actor.id) return true;
  const match = OWNER_SEGMENT.exec(segments[0]);
  if (!match) return false;
  return sameText(match[2], await ownerTag(secret, actor.id, match[1]));
}

async function canWrite(db: DbPort, actor: AuthUser, bucket: string): Promise<boolean> {
  if (bucket === BLOG_BUCKET) {
    const row = await db.prepare("SELECT blog_role FROM profiles WHERE id = ?").bind(actor.id).first<{ blog_role: string | null }>();
    return BLOG_WRITER_ROLES.has(row?.blog_role ?? "");
  }
  return false;
}

class TooLargeError extends Error {}

// Stops reading once the body passes the limit, so a chunked body without
// Content-Length cannot make the Worker buffer an arbitrary amount.
async function readBodyCapped(request: Request, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  const declared = Number(request.headers.get("Content-Length"));
  if (Number.isFinite(declared) && declared > limit) throw new TooLargeError();
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > limit) {
      await reader.cancel();
      throw new TooLargeError();
    }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function handleGet(db: DbPort, bucket: string, path: string): Promise<Response> {
  if (!path) return fail(400, "missing_path", "Missing file path");
  if (hasDotDot(path)) return fail(400, "invalid_path", "Invalid file path");
  const row = await db
    .prepare("SELECT content, content_type FROM storage WHERE bucket = ? AND path = ?")
    .bind(bucket, path)
    .first<{ content: unknown; content_type: string | null }>();
  if (!row || !row.content) return fail(404, "not_found", "File not found");

  const bytes = decodeStoredContent(row.content);
  // Only the four image types are served by name; anything else goes out as an
  // opaque download so a legacy text/html row cannot run as a page on this origin.
  const type = detectImageType(bytes) ?? "application/octet-stream";
  // The copy gives an ArrayBuffer-backed view, which BodyInit requires.
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000" },
  });
}

async function handlePost(request: Request, actor: AuthUser, db: DbPort, bucket: string, secret: string): Promise<Response> {
  let form: FormData;
  try {
    const body = await readBodyCapped(request, MAX_UPLOAD_BYTES + MULTIPART_HEADROOM);
    form = await new Response(body, { headers: { "Content-Type": request.headers.get("Content-Type") ?? "" } }).formData();
  } catch (error: unknown) {
    if (error instanceof TooLargeError) return fail(413, "too_large", "File is larger than 5 MB");
    return fail(400, "invalid_body", "Expected multipart form data");
  }

  const file = form.get("file");
  const path = form.get("path");
  if (!(file instanceof Blob) || typeof path !== "string" || path === "") {
    return fail(400, "missing_file", "Missing file or path parameter");
  }
  if (hasDotDot(path)) return fail(400, "invalid_path", "Invalid file path");
  const owned = OWNER_BUCKETS.has(bucket);
  // A "<uid>/name" path from an old cached client is refused on purpose: the server picks the folder.
  const allowed = owned ? !path.includes("/") : await canWrite(db, actor, bucket);
  if (!allowed) return fail(403, "forbidden", "Not allowed to write this path");
  if (file.size > MAX_UPLOAD_BYTES) return fail(413, "too_large", "File is larger than 5 MB");

  const content = await file.arrayBuffer();
  const type = detectImageType(new Uint8Array(content));
  if (!type) return fail(415, "unsupported_type", "Only PNG, JPEG, WebP, and GIF images are accepted");

  if (owned) {
    const key = `${await newOwnerSegment(secret, actor.id)}/${path}`;
    await db
      .prepare("INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, ?)")
      .bind(bucket, key, content, type)
      .run();
    return created(request, bucket, key);
  }

  await db
    .prepare(
      `INSERT INTO storage (bucket, path, content, content_type) VALUES (?, ?, ?, ?)
       ON CONFLICT(bucket, path) DO UPDATE SET content = excluded.content, content_type = excluded.content_type`,
    )
    .bind(bucket, path, content, type)
    .run();
  return created(request, bucket, path);
}

function created(request: Request, bucket: string, path: string): Response {
  const origin = new URL(request.url).origin;
  return json(201, { path, url: `${origin}/api/storage/${bucket}/${path}` });
}

async function handleDelete(request: Request, actor: AuthUser, db: DbPort, bucket: string, secret: string): Promise<Response> {
  let paths: unknown;
  try {
    const body: unknown = await request.json();
    paths = body && typeof body === "object" ? (body as { paths?: unknown }).paths : undefined;
  } catch {
    return fail(400, "invalid_body", "Expected a JSON body");
  }
  if (!Array.isArray(paths) || !paths.every((p): p is string => typeof p === "string" && p !== "")) {
    return fail(400, "missing_paths", "Missing paths array in body");
  }
  // The permission check and the delete each cost up to one query per path.
  if (paths.length > MAX_DELETE_PATHS) return fail(400, "too_many_paths", "Too many paths in one request");
  if (paths.some(hasDotDot)) return fail(400, "invalid_path", "Invalid file path");
  // Every path is checked before anything is deleted, so a mixed batch changes nothing.
  for (const path of paths) {
    const allowed = OWNER_BUCKETS.has(bucket) ? await ownsKey(secret, actor, path) : await canWrite(db, actor, bucket);
    if (!allowed) return fail(403, "forbidden", "Not allowed to delete this path");
  }
  for (const path of paths) {
    await db.prepare("DELETE FROM storage WHERE bucket = ? AND path = ?").bind(bucket, path).run();
  }
  return json(200, { success: true });
}

async function route(request: Request, actor: AuthUser | null, db: DbPort, secret: string | undefined): Promise<Response> {
  const url = new URL(request.url);
  const parts = url.pathname.split("/").filter(Boolean); // ["api", "storage", bucket, ...path]
  if (parts.length < 3) return fail(400, "invalid_path", "Invalid storage path");
  const bucket = parts[2];

  if (request.method === "GET") return handleGet(db, bucket, parts.slice(3).join("/"));
  if (request.method !== "POST" && request.method !== "DELETE") {
    return fail(405, "method_not_allowed", "Method Not Allowed");
  }
  if (!actor) return fail(401, "unauthorized", "Unauthorized");
  if (hasDotDot(bucket)) return fail(400, "invalid_path", "Invalid storage path");
  // Only owner buckets sign keys; blog-images keeps working without the secret.
  const key = secret ?? "";
  if (OWNER_BUCKETS.has(bucket) && !key) return fail(500, "misconfigured", "Server misconfigured");
  return request.method === "POST" ? handlePost(request, actor, db, bucket, key) : handleDelete(request, actor, db, bucket, key);
}

/** `actor` is the verified token owner, or null; GET ignores it. `secret` signs owner keys. */
export async function handleStorage(request: Request, actor: AuthUser | null, db: DbPort, secret?: string): Promise<Response> {
  try {
    return withNosniff(await route(request, actor, db, secret));
  } catch {
    // SQL and driver messages never reach the client.
    return withNosniff(fail(500, "storage_error", "Storage error"));
  }
}
