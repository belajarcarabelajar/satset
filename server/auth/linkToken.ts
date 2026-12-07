// Signed, expiring links for email change and password reset. Each MAC covers a purpose string and
// the profile's current binding (email and password hash), so a token dies once either changes.

export type LinkPurpose = "email-change" | "password-reset";

export interface LinkClaims {
  sub: string;
  email?: string;
}

const PURPOSES: Record<LinkPurpose, { prefix: string; mac: string; lifetimeMs: number }> = {
  "email-change": { prefix: "ec1.", mac: "satset-email-change-v1.", lifetimeMs: 24 * 60 * 60 * 1000 },
  "password-reset": { prefix: "pr1.", mac: "satset-password-reset-v1.", lifetimeMs: 60 * 60 * 1000 },
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function fromBase64url(str: string): Uint8Array<ArrayBuffer> {
  let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
  while (base64.length % 4) base64 += "=";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function hmacKey(secret: string, usage: "sign" | "verify"): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [usage]);
}

export async function createLinkToken(
  purpose: LinkPurpose,
  claims: LinkClaims,
  binding: string,
  secret: string,
  now = Date.now(),
): Promise<string> {
  const { prefix, mac, lifetimeMs } = PURPOSES[purpose];
  const body: Record<string, unknown> = { sub: claims.sub };
  if (claims.email !== undefined) body.email = claims.email;
  body.exp = now + lifetimeMs;
  const payload = toBase64url(encoder.encode(JSON.stringify(body)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret, "sign"), encoder.encode(`${mac}${payload}.${binding}`));
  return `${prefix}${payload}.${toBase64url(new Uint8Array(sig))}`;
}

export async function readLinkToken(
  purpose: LinkPurpose,
  token: unknown,
  bindingFor: (sub: string) => Promise<string | null>,
  secret: string,
  now = Date.now(),
): Promise<LinkClaims | null> {
  const { prefix, mac } = PURPOSES[purpose];
  if (typeof token !== "string" || !token.startsWith(prefix)) return null;
  const parts = token.slice(prefix.length).split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  try {
    // Only sub is read before the MAC check, to look up the binding the MAC covers.
    const claims = JSON.parse(decoder.decode(fromBase64url(payload))) as unknown;
    if (typeof claims !== "object" || claims === null) return null;
    const { sub, email, exp } = claims as Record<string, unknown>;
    if (typeof sub !== "string" || sub === "") return null;
    const binding = await bindingFor(sub);
    if (binding === null) return null;
    const valid = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret, "verify"),
      fromBase64url(sig),
      encoder.encode(`${mac}${payload}.${binding}`),
    );
    if (!valid) return null;
    if (typeof exp !== "number" || exp <= now) return null;
    if (email !== undefined && typeof email !== "string") return null;
    return email === undefined ? { sub } : { sub, email };
  } catch {
    return null;
  }
}
