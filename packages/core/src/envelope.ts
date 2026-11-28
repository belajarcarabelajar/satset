// Envelope v1 for the agent inbox: s1|p256|<ephemeral pub>|<salt>|<iv>|<ct>, every field base64url without padding.
// ECDH P-256, then HKDF-SHA256(salt, info = "satset-inbox-v1" || ephPub || inboxPub), then AES-256-GCM
// with AAD = the ASCII header "s1|p256|<eph>|<salt>|<iv>". Pure WebCrypto: runs in Bun, Node and browsers.

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = globalThis.crypto.subtle;
const P256 = { name: "ECDH", namedCurve: "P-256" } as const;
const INFO_PREFIX = enc.encode("satset-inbox-v1");
const B64URL = /^[A-Za-z0-9_-]+$/;

export const MAX_ENVELOPE_BYTES = 262144;

export function b64u(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function unb64u(text: string): Uint8Array<ArrayBuffer> {
  if (!B64URL.test(text)) throw new Error("bad_base64url");
  const pad = text.length % 4 === 0 ? "" : "=".repeat(4 - (text.length % 4));
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Raw uncompressed point 0x04 || x || y from a P-256 JWK (public or private). */
export function rawFromJwk(jwk: JsonWebKey): Uint8Array<ArrayBuffer> {
  if (jwk.kty !== "EC" || jwk.crv !== "P-256" || !jwk.x || !jwk.y) throw new Error("bad_jwk");
  const x = unb64u(jwk.x);
  const y = unb64u(jwk.y);
  if (x.length !== 32 || y.length !== 32) throw new Error("bad_jwk");
  return concat(new Uint8Array([4]), x, y);
}

async function importPublic(raw: Uint8Array): Promise<CryptoKey> {
  if (raw.length !== 65 || raw[0] !== 4) throw new Error("bad_public_key");
  return subtle.importKey("raw", new Uint8Array(raw), P256, true, []);
}

async function aesKey(shared: ArrayBuffer, salt: Uint8Array, ephPub: Uint8Array, inboxPub: Uint8Array): Promise<CryptoKey> {
  const ikm = await subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(salt), info: concat(INFO_PREFIX, ephPub, inboxPub) },
    ikm,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Fixed ephemeral key, salt and iv: only for the known-answer vector, never in production. */
export interface SealFixed {
  ephemeralPrivateJwk: JsonWebKey;
  salt: Uint8Array;
  iv: Uint8Array;
}

/** Seals UTF-8 text to an inbox public key given as the raw 65-byte point. */
export async function seal(plaintext: string, inboxPubRaw: Uint8Array, fixed?: SealFixed): Promise<string> {
  const inboxPub = await importPublic(inboxPubRaw);
  let ephPriv: CryptoKey;
  let ephPub: Uint8Array;
  if (fixed) {
    ephPriv = await subtle.importKey("jwk", fixed.ephemeralPrivateJwk, P256, false, ["deriveBits"]);
    ephPub = rawFromJwk(fixed.ephemeralPrivateJwk);
  } else {
    const pair = (await subtle.generateKey(P256, true, ["deriveBits"])) as CryptoKeyPair;
    ephPriv = pair.privateKey;
    ephPub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
  }
  const salt = new Uint8Array(fixed?.salt ?? crypto.getRandomValues(new Uint8Array(16)));
  const iv = new Uint8Array(fixed?.iv ?? crypto.getRandomValues(new Uint8Array(12)));
  const shared = await subtle.deriveBits({ name: "ECDH", public: inboxPub }, ephPriv, 256);
  const key = await aesKey(shared, salt, ephPub, inboxPubRaw);
  const header = `s1|p256|${b64u(ephPub)}|${b64u(salt)}|${b64u(iv)}`;
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(header) }, key, enc.encode(plaintext)));
  return `${header}|${b64u(ct)}`;
}

export interface ParsedEnvelope {
  header: string;
  ephPub: Uint8Array<ArrayBuffer>;
  salt: Uint8Array<ArrayBuffer>;
  iv: Uint8Array<ArrayBuffer>;
  ct: Uint8Array<ArrayBuffer>;
}

/**
 * Server-side shape check that never decodes the ciphertext: size cap, version, algorithm, the exact
 * base64url lengths of the fixed fields (eph 65 B = 87 chars, salt 16 B = 22, iv 12 B = 16) and a
 * ciphertext of at least 17 bytes (GCM tag plus one byte).
 * Throws Error("bad_envelope" | "too_large" | "unsupported_version" | "unsupported_algorithm").
 */
export function checkEnvelopeShape(envelope: unknown): void {
  if (typeof envelope !== "string") throw new Error("bad_envelope");
  if (envelope.length > MAX_ENVELOPE_BYTES) throw new Error("too_large");
  const parts = envelope.split("|", 7);
  if (parts[0] !== "s1") throw new Error("unsupported_version");
  if (parts.length !== 6) throw new Error("bad_envelope");
  if (parts[1] !== "p256") throw new Error("unsupported_algorithm");
  const [, , eph, salt, iv, ct] = parts;
  if (eph.length !== 87 || !eph.startsWith("B") || salt.length !== 22 || iv.length !== 16) throw new Error("bad_envelope");
  if (ct.length < 23 || ct.length % 4 === 1 || !B64URL.test(eph + salt + iv) || !B64URL.test(ct)) throw new Error("bad_envelope");
}

/** Full parse for unsealing: runs the shape check, then decodes every field. */
export function parseEnvelope(envelope: string): ParsedEnvelope {
  checkEnvelopeShape(envelope);
  const parts = envelope.split("|");
  const ephPub = unb64u(parts[2]);
  const salt = unb64u(parts[3]);
  const iv = unb64u(parts[4]);
  const ct = unb64u(parts[5]);
  if (ephPub.length !== 65 || ephPub[0] !== 4 || salt.length !== 16 || iv.length !== 12 || ct.length < 17) throw new Error("bad_envelope");
  return { header: parts.slice(0, 5).join("|"), ephPub, salt, iv, ct };
}

/** Opens an envelope with the inbox private key. Throws on any tampering or a wrong key. */
export async function unseal(envelope: string, inboxPriv: CryptoKey, inboxPubRaw: Uint8Array): Promise<string> {
  const p = parseEnvelope(envelope);
  const eph = await importPublic(p.ephPub);
  const shared = await subtle.deriveBits({ name: "ECDH", public: eph }, inboxPriv, 256);
  const key = await aesKey(shared, p.salt, p.ephPub, inboxPubRaw);
  const pt = await subtle.decrypt({ name: "AES-GCM", iv: p.iv, additionalData: enc.encode(p.header) }, key, p.ct);
  return dec.decode(pt);
}
