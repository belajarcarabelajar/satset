import { b64u, unb64u } from "./envelope";

export type Pairing = { base_url: string; api_key: string; inbox_pub: string; inbox_key_id: string };

const PREFIX = "satset-pair-v1.";
const FIELDS = ["base_url", "api_key", "inbox_pub", "inbox_key_id"] as const;

export function encodePairing(p: Pairing): string {
  const { base_url, api_key, inbox_pub, inbox_key_id } = p;
  return PREFIX + b64u(new TextEncoder().encode(JSON.stringify({ base_url, api_key, inbox_pub, inbox_key_id })));
}

/** Validates a decoded pairing object. Throws Error("bad_pairing"). Shared by the string parser and the local store. */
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
  return p;
}

/** Parses a pairing string `satset-pair-v1.<base64url JSON>`. Throws Error("bad_pairing"). */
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
