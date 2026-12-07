// Email verification links. The token is not a JWT and its MAC covers a purpose prefix, so a
// verification token never passes verifyToken and a session token never passes here.

import { fromBase64url, hmacKey, toBase64url } from "./jwt";

const LIFETIME_MS = 24 * 60 * 60 * 1000;
const PURPOSE = "satset-email-verify-v1.";
const PREFIX = "ev1.";

export interface VerificationClaims {
  sub: string;
  email: string;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function createVerificationToken(
  claims: VerificationClaims,
  secret: string,
  now = Date.now(),
): Promise<string> {
  const payload = toBase64url(encoder.encode(JSON.stringify({ sub: claims.sub, email: claims.email, exp: now + LIFETIME_MS })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), encoder.encode(PURPOSE + payload));
  return `${PREFIX}${payload}.${toBase64url(new Uint8Array(sig))}`;
}

export async function readVerificationToken(
  token: unknown,
  secret: string,
  now = Date.now(),
): Promise<VerificationClaims | null> {
  if (typeof token !== "string" || !token.startsWith(PREFIX)) return null;
  const parts = token.slice(PREFIX.length).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret, "verify"),
      fromBase64url(sig),
      encoder.encode(PURPOSE + payload),
    );
    if (!valid) return null;
    const claims = JSON.parse(decoder.decode(fromBase64url(payload))) as Record<string, unknown>;
    if (typeof claims.sub !== "string" || typeof claims.email !== "string" || typeof claims.exp !== "number") return null;
    if (claims.exp <= now) return null;
    return { sub: claims.sub, email: claims.email };
  } catch {
    return null;
  }
}
