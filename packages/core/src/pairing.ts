import { b64u, unb64u } from "./envelope";

export type Pairing = { base_url: string; api_key: string; inbox_pub: string; inbox_key_id: string; expires_at?: string | null };

const PREFIX = "satset-pair-v1.";
const FIELDS = ["base_url", "api_key", "inbox_pub", "inbox_key_id"] as const;
const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);
const HTTPS_ONLY = "bad_pairing: base_url must use https (plain http is allowed only for localhost, 127.0.0.1 and [::1])";

export function encodePairing(p: Pairing): string {
  const { base_url, api_key, inbox_pub, inbox_key_id, expires_at } = p;
  // JSON.stringify drops an undefined expires_at, so a pairing without one encodes as before.
  return PREFIX + b64u(new TextEncoder().encode(JSON.stringify({ base_url, api_key, inbox_pub, inbox_key_id, expires_at })));
}

function assertBaseUrl(raw: string): void {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("bad_pairing");
  }
  if (url.protocol === "https:") return;
  if (url.protocol === "http:" && LOOPBACK.has(url.hostname)) return;
  throw new Error(HTTPS_ONLY);
}

/** ISO 8601 date-time with a zone, as Date.prototype.toISOString writes it (offsets allowed). */
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Validates a decoded pairing object. Throws Error("bad_pairing"), or an Error whose message starts
 * with "bad_pairing:" and names https when the base URL is plain http on a non-loopback host.
 * Shared by the string parser and the local store.
 */
export function assertPairing(value: unknown): Pairing {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new Error("bad_pairing");
  const v = value as Record<string, unknown>;
  for (const k of FIELDS) if (typeof v[k] !== "string" || v[k] === "") throw new Error("bad_pairing");
  const p = { base_url: v.base_url, api_key: v.api_key, inbox_pub: v.inbox_pub, inbox_key_id: v.inbox_key_id } as Pairing;
  if (!p.api_key.startsWith("satset_sk_")) throw new Error("bad_pairing");
  let pub: Uint8Array;
  try {
    pub = unb64u(p.inbox_pub);
  } catch {
    throw new Error("bad_pairing");
  }
  if (pub.length !== 65) throw new Error("bad_pairing");
  assertBaseUrl(p.base_url);
  if (v.expires_at !== undefined) {
    if (v.expires_at !== null && (typeof v.expires_at !== "string" || !ISO_DATE_TIME.test(v.expires_at) || Number.isNaN(Date.parse(v.expires_at)))) throw new Error("bad_pairing");
    p.expires_at = v.expires_at as string | null;
  }
  return p;
}

/** Parses a pairing string `satset-pair-v1.<base64url JSON>`. Throws as assertPairing does. */
export function parsePairing(s: string): Pairing {
  const text = s.trim();
  if (!text.startsWith(PREFIX)) throw new Error("bad_pairing");
  let decoded: unknown;
  try {
    decoded = JSON.parse(new TextDecoder().decode(unb64u(text.slice(PREFIX.length))));
  } catch {
    throw new Error("bad_pairing");
  }
  return assertPairing(decoded);
}
