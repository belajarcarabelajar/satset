// GET /api/sync/{key,notes,ids}: a read key (scope notes:read) fetches the owner's note ciphertext and
// passphrase-wrapped data key for a client that decrypts locally. Gates run cheapest first, as in the agent
// inbox, and a refused key never reaches the rate table.
import { getPlanTier } from "../billing/plan";
import type { DbPort } from "../db/port";
import { fail, LAST_USED_THROTTLE_MS, RATE_LIMIT_PER_MINUTE, RATE_SQL } from "../agent/inbox";
import { hashApiKey, lookupApiKey, parseBearerKey, SCOPE_NOTES_READ } from "../auth/apiKey";

export interface SyncEnv {
  DB: DbPort;
  CREATOR_USER_ID?: string;
  now?: () => number;
}

const SYNC_PAGE_SIZE = 100;
const PREFIX = "/api/sync/";
const ROUTES = new Set(["key", "notes", "ids"]);
const PAID = new Set(["pro", "team"]);


// The recovery-wrapped key is never selected, so no code path can return it.
const KEY_SQL =
  "SELECT p.email, uk.wrapped_dek_pass, uk.pass_salt, uk.kdf, uk.kdf_iterations, uk.key_id " +
  "FROM user_keys uk LEFT JOIN profiles p ON p.id = uk.user_id WHERE uk.user_id = ? LIMIT 1";
const NOTE_COLUMNS = "id, title, content, labels, pinned, archived, encrypted, created_at, updated_at, timestamp";
const NOTES_FIRST_SQL = `SELECT ${NOTE_COLUMNS} FROM notes WHERE user_id = ? ORDER BY updated_at ASC, id ASC LIMIT ${SYNC_PAGE_SIZE}`;
const NOTES_AFTER_SQL =
  `SELECT ${NOTE_COLUMNS} FROM notes WHERE user_id = ? AND (updated_at > ? OR (updated_at = ? AND id > ?)) ` +
  `ORDER BY updated_at ASC, id ASC LIMIT ${SYNC_PAGE_SIZE}`;

interface NoteRow {
  id: string;
  title: string;
  content: string | null;
  labels: string | null;
  pinned: number | null;
  archived: number | null;
  encrypted: number | null;
  created_at: string;
  updated_at: string;
  timestamp: number;
}

function parseLabels(raw: string | null): unknown[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** "<updated_at>|<id>" split at the first bar; null when a part is missing. */
function parseCursor(after: string): [string, string] | null {
  const bar = after.indexOf("|");
  if (bar <= 0 || bar === after.length - 1) return null;
  return [after.slice(0, bar), after.slice(bar + 1)];
}

async function keyRoute(db: DbPort, userId: string): Promise<Response> {
  const row = await db.prepare(KEY_SQL).bind(userId).first<Record<string, unknown>>();
  if (!row) return fail(404, "no_user_key");
  return Response.json({
    email: row.email ?? null,
    wrapped_dek_pass: row.wrapped_dek_pass,
    pass_salt: row.pass_salt,
    kdf: row.kdf,
    kdf_iterations: row.kdf_iterations,
    key_id: row.key_id,
  });
}

async function notesRoute(db: DbPort, userId: string, url: URL): Promise<Response> {
  const after = url.searchParams.get("after");
  let statement;
  if (after === null) {
    statement = db.prepare(NOTES_FIRST_SQL).bind(userId);
  } else {
    const cursor = parseCursor(after);
    if (!cursor) return fail(400, "bad_cursor");
    statement = db.prepare(NOTES_AFTER_SQL).bind(userId, cursor[0], cursor[0], cursor[1]);
  }
  const { results } = await statement.all<NoteRow>();
  const notes = results.map((n) => ({
    id: n.id,
    title: n.title,
    content: n.content,
    labels: parseLabels(n.labels),
    pinned: !!n.pinned,
    archived: !!n.archived,
    encrypted: !!n.encrypted,
    created_at: n.created_at,
    updated_at: n.updated_at,
    timestamp: n.timestamp,
  }));
  const last = results[results.length - 1];
  const next = results.length === SYNC_PAGE_SIZE ? `${last.updated_at}|${last.id}` : null;
  return Response.json({ notes, next });
}

async function idsRoute(db: DbPort, userId: string): Promise<Response> {
  const { results } = await db.prepare("SELECT id FROM notes WHERE user_id = ?").bind(userId).all<{ id: string }>();
  return Response.json({ ids: results.map((row) => row.id) });
}

async function serve(request: Request, env: SyncEnv): Promise<Response> {
  if (request.method !== "GET") return fail(405, "method_not_allowed", { Allow: "GET" });
  const url = new URL(request.url);
  const route = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : "";
  if (!ROUTES.has(route)) return fail(404, "not_found");

  const now = env.now ? env.now() : Date.now();
  const db = env.DB;

  const token = parseBearerKey(request.headers.get("authorization"));
  if (!token) return fail(401, "invalid_key");
  const key = await lookupApiKey(db, await hashApiKey(token));
  if (!key) return fail(401, "invalid_key");
  if (key.revoked) return fail(401, "key_revoked");
  // Same rule as the agent inbox and the web app's isExpired: a null expiry never expires.
  if (key.expires_at && Date.parse(key.expires_at) < now) return fail(401, "key_expired");
  if (key.scope !== SCOPE_NOTES_READ) return fail(403, "scope_forbidden");
  if (!PAID.has(await getPlanTier(db, key.user_id, env.CREATOR_USER_ID))) return fail(403, "plan_required");

  const rate = await db.prepare(RATE_SQL).bind(key.id, now - (now % 60_000)).first<{ count: number }>();
  if (!rate || rate.count > RATE_LIMIT_PER_MINUTE) return fail(429, "rate_limited");

  if (!key.last_used_at || now - Date.parse(key.last_used_at) >= LAST_USED_THROTTLE_MS) {
    await db.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").bind(new Date(now).toISOString(), key.id).run();
  }

  if (route === "key") return keyRoute(db, key.user_id);
  if (route === "notes") return notesRoute(db, key.user_id, url);
  return idsRoute(db, key.user_id);
}

async function serveOrInternal(request: Request, env: SyncEnv): Promise<Response> {
  try {
    return await serve(request, env);
  } catch (error: unknown) {
    // D1 messages name tables and constraints, so only the error name is logged and nothing raw is returned.
    console.log("[api/sync] request failed:", error instanceof Error ? error.name : typeof error);
    return Response.json({ error: "Internal error", code: "internal" }, { status: 500 });
  }
}

// Answers carry ciphertext and the wrapped data key, so no cache between the plugin and the server may keep them.
export async function handleSync(request: Request, env: SyncEnv): Promise<Response> {
  const res = await serveOrInternal(request, env);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
