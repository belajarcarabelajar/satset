// API-key authentication for agent clients: the bearer format, the stored hash, and the one-read key lookup.
import type { DbPort } from "../db/port";

const BEARER = /^Bearer (satset_sk_[0-9a-f]{64})$/;

/** The token of an `Authorization: Bearer satset_sk_<64 hex>` header, or null for anything else. */
export function parseBearerKey(header: string | null): string | null {
  return header ? (BEARER.exec(header)?.[1] ?? null) : null;
}

/** SHA-256 of the token as lowercase hex, the form the web app stores in api_keys.token_hash. */
export async function hashApiKey(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  let out = "";
  for (let i = 0; i < digest.length; i++) out += digest[i].toString(16).padStart(2, "0");
  return out;
}

/** A key that only writes sealed notes to POST /api/agent/inbox; every key created before scopes has it. */
export const SCOPE_INBOX = "inbox";
/** A key that only reads the owner's note ciphertext and passphrase-wrapped data key. */
export const SCOPE_NOTES_READ = "notes:read";

export type ApiKeyScope = typeof SCOPE_INBOX | typeof SCOPE_NOTES_READ;

export interface ApiKeyRow {
  id: string;
  user_id: string;
  scope: ApiKeyScope;
  revoked: number;
  expires_at: string | null;
  last_used_at: string | null;
  /** The user's current inbox key id; null when the user has no inbox key. */
  current_inbox_key_id: string | null;
  /** Unimported agent inbox items of the user (the web app deletes rows on import). */
  inbox_count: number;
}

// One read for the request path: the key, the user's inbox key id and the inbox count.
const KEY_SQL =
  "SELECT k.id, k.user_id, k.scope, k.revoked, k.expires_at, k.last_used_at, uk.inbox_key_id AS current_inbox_key_id, " +
  "(SELECT COUNT(*) FROM agent_inbox a WHERE a.user_id = k.user_id) AS inbox_count " +
  "FROM api_keys k LEFT JOIN user_keys uk ON uk.user_id = k.user_id WHERE k.token_hash = ? LIMIT 1";

export async function lookupApiKey(db: DbPort, tokenHash: string): Promise<ApiKeyRow | null> {
  return await db.prepare(KEY_SQL).bind(tokenHash).first<ApiKeyRow>();
}
