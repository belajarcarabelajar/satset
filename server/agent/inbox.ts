// POST /api/agent/inbox: an agent client stores one sealed note for the key's owner. The server only
// checks the envelope's shape; it cannot read the note. Checks run cheapest first, and nothing a
// refused key sends reaches the rate table or the inbox.
import { checkEnvelopeShape, MAX_ENVELOPE_BYTES } from "@satset/core";
import { getPlanTier } from "../billing/plan";
import type { DbPort } from "../db/port";
import { hashApiKey, lookupApiKey, parseBearerKey, SCOPE_INBOX } from "../auth/apiKey";

export interface AgentInboxEnv {
  DB: DbPort;
  CREATOR_USER_ID?: string;
  now?: () => number;
}

export const RATE_LIMIT_PER_MINUTE = 30;
export const INBOX_CAP = 500;
export const LAST_USED_THROTTLE_MS = 10 * 60_000;
// The JSON wrapper around the envelope ({"envelope":"...","inbox_key_id":"..."}) needs a little room above the envelope cap.
const MAX_BODY_BYTES = MAX_ENVELOPE_BYTES + 1024;
const PAID = new Set(["pro", "team"]);

// dup-defs: allow gateway.ts fail builds a DbResult for the policy gateway, this one an HTTP Response
export const fail = (status: number, code: string, headers?: Record<string, string>) =>
  Response.json({ error: code, code }, { status, headers });

// Shared with the sync API: one minute window per key, whatever the route.
export const RATE_SQL =
  "INSERT INTO api_key_rate (api_key_id, window_start, count) VALUES (?, ?, 1) ON CONFLICT(api_key_id) DO UPDATE SET " +
  "count = CASE WHEN window_start = excluded.window_start THEN count + 1 ELSE 1 END, window_start = excluded.window_start RETURNING count";

async function accept(request: Request, env: AgentInboxEnv): Promise<Response> {
  const now = env.now ? env.now() : Date.now();
  const db = env.DB;

  const token = parseBearerKey(request.headers.get("authorization"));
  if (!token) return fail(401, "invalid_key");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return fail(413, "too_large");

  const key = await lookupApiKey(db, await hashApiKey(token));
  if (!key) return fail(401, "invalid_key");
  if (key.revoked) return fail(401, "key_revoked");
  // Same rule as the web app's isExpired: a null expiry never expires.
  if (key.expires_at && Date.parse(key.expires_at) < now) return fail(401, "key_expired");
  if (key.scope !== SCOPE_INBOX) return fail(403, "scope_forbidden");
  if (!PAID.has(await getPlanTier(db, key.user_id, env.CREATOR_USER_ID))) return fail(403, "plan_required");

  // Fixed one-minute window, one upsert per request.
  const rate = await db.prepare(RATE_SQL).bind(key.id, now - (now % 60_000)).first<{ count: number }>();
  if (!rate || rate.count > RATE_LIMIT_PER_MINUTE) return fail(429, "rate_limited");

  // Measured after the read too: a chunked body has no content-length to check up front.
  const raw = await request.arrayBuffer();
  if (raw.byteLength > MAX_BODY_BYTES) return fail(413, "too_large");
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(raw));
  } catch {
    return fail(422, "bad_envelope");
  }
  const { envelope, inbox_key_id: inboxKeyId } = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (typeof envelope !== "string" || typeof inboxKeyId !== "string" || !inboxKeyId) return fail(422, "bad_envelope");
  try {
    checkEnvelopeShape(envelope);
  } catch (error) {
    return (error as Error).message === "too_large" ? fail(413, "too_large") : fail(422, "bad_envelope");
  }

  // A null current key means the user has no inbox key, so no pairing string can be valid.
  if (inboxKeyId !== key.current_inbox_key_id) return fail(409, "inbox_key_rotated");
  // Soft cap: concurrent writes can pass it by a few items.
  if (key.inbox_count >= INBOX_CAP) return fail(429, "inbox_full");

  const id = crypto.randomUUID();
  const at = new Date(now).toISOString();
  await db
    .prepare("INSERT INTO agent_inbox (id, user_id, api_key_id, inbox_key_id, envelope, byte_size, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, key.user_id, key.id, inboxKeyId, envelope, new TextEncoder().encode(envelope).byteLength, at)
    .run();

  if (!key.last_used_at || now - Date.parse(key.last_used_at) >= LAST_USED_THROTTLE_MS) {
    await db.prepare("UPDATE api_keys SET last_used_at = ? WHERE id = ?").bind(at, key.id).run();
  }
  return Response.json({ id }, { status: 201 });
}

export async function handleAgentInbox(request: Request, env: AgentInboxEnv): Promise<Response> {
  try {
    return await accept(request, env);
  } catch (error: unknown) {
    // D1 messages name tables and constraints, so only the error name is logged and nothing raw is returned.
    console.log("[api/agent/inbox] request failed:", error instanceof Error ? error.name : typeof error);
    return Response.json({ error: "Internal error", code: "internal" }, { status: 500 });
  }
}
