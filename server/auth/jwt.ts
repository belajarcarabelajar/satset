// Session tokens for every Pages Function. WebCrypto only: this runs on Cloudflare Workers.
import type { DbPort } from "../db/port";

const TOKEN_LIFETIME_S = 30 * 24 * 60 * 60;

export interface TokenClaims {
  sub: string;
  email?: string;
}

export interface AuthUser {
  id: string;
  email?: string;
}

export class MissingSecretError extends Error {
  constructor() {
    super("JWT_SECRET is not configured");
    this.name = "MissingSecretError";
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function toBase64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

// Built with `new Uint8Array(length)` so the type is backed by ArrayBuffer,
// which crypto.subtle.verify requires; Uint8Array.from widens to ArrayBufferLike.
export function fromBase64url(str: string): Uint8Array<ArrayBuffer> {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

// Decoding through bytes keeps non-ASCII emails intact; atob alone yields Latin-1.
function decodeJsonPart(part: string): unknown {
  return JSON.parse(decoder.decode(fromBase64url(part)));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function hmacKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

export async function signToken(claims: TokenClaims, secret: string, now = Date.now()): Promise<string> {
  if (!secret) throw new MissingSecretError();
  const iat = Math.floor(now / 1000);
  const header = toBase64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const payload = toBase64url(
    encoder.encode(JSON.stringify({ sub: claims.sub, email: claims.email, iat, exp: iat + TOKEN_LIFETIME_S })),
  );
  const data = `${header}.${payload}`;
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), encoder.encode(data));
  return `${data}.${toBase64url(new Uint8Array(signature))}`;
}

export async function verifyToken(token: string, secret: string, now = Date.now()): Promise<TokenClaims | null> {
  const verified = await verifyWithIat(token, secret, now);
  return verified ? verified.claims : null;
}

async function verifyWithIat(
  token: string,
  secret: string,
  now: number,
): Promise<{ claims: TokenClaims; iat: number | undefined } | null> {
  if (!secret) throw new MissingSecretError();
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;
  try {
    const header = decodeJsonPart(headerB64);
    if (!isRecord(header) || header.alg !== "HS256") return null;

    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret, "verify"),
      fromBase64url(signatureB64),
      encoder.encode(`${headerB64}.${payloadB64}`),
    );
    if (!valid) return null;

    const payload = decodeJsonPart(payloadB64);
    if (!isRecord(payload) || typeof payload.sub !== "string" || payload.sub === "") return null;
    if (typeof payload.exp !== "number" || payload.exp <= Math.floor(now / 1000)) return null;
    const claims = typeof payload.email === "string" ? { sub: payload.sub, email: payload.email } : { sub: payload.sub };
    return { claims, iat: typeof payload.iat === "number" ? payload.iat : undefined };
  } catch {
    // Bad base64 or JSON comes from the client, so it is a rejected token, not a server fault.
    return null;
  }
}

// The secret is checked before the header so a misconfigured server answers 500
// instead of treating every caller as anonymous.
// One primary-key read on profiles per request that carries a valid token: a token issued
// before the user's last logout (profiles.token_valid_after) is rejected. A token whose
// profile row is gone keeps the old behaviour and is accepted.
export async function getUser(request: Request, env: { JWT_SECRET?: string; DB: DbPort }): Promise<AuthUser | null> {
  const secret = env.JWT_SECRET;
  if (!secret) throw new MissingSecretError();
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const verified = await verifyWithIat(authHeader.substring(7), secret, Date.now());
  if (!verified) return null;
  const row = await env.DB.prepare("SELECT token_valid_after FROM profiles WHERE id = ?")
    .bind(verified.claims.sub)
    .first<{ token_valid_after: number | null }>();
  // signToken always writes iat; one without it counts as issued at 0, so any logout revokes it.
  if (row && (verified.iat ?? 0) < Number(row.token_valid_after ?? 0)) return null;
  return { id: verified.claims.sub, email: verified.claims.email };
}

// Every token the user holds now, on any device, stops working on its next request.
export async function revokeTokens(db: DbPort, userId: string, now = Date.now()): Promise<void> {
  await db
    .prepare("UPDATE profiles SET token_valid_after = ? WHERE id = ?")
    .bind(Math.floor(now / 1000), userId)
    .run();
}

/**
 * Seconds since epoch at which the request's valid bearer token was issued, or null
 * (no token, invalid token, or no numeric `iat`). Sensitive actions use it to require a recent login.
 * It does not check revocation: callers run getUser first, which applies token_valid_after.
 */
export async function tokenIssuedAt(request: Request, env: { JWT_SECRET?: string }): Promise<number | null> {
  const secret = env.JWT_SECRET;
  if (!secret) throw new MissingSecretError();
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const verified = await verifyWithIat(authHeader.substring(7), secret, Date.now());
  return verified?.iat ?? null;
}

export function misconfigured(): Response {
  return new Response(JSON.stringify({ error: "Server misconfigured", code: "missing_jwt_secret" }), {
    status: 500,
    headers: { "Content-Type": "application/json" },
  });
}
