// Standalone HS256 signer for tests. It deliberately imports no production module,
// so a bug in the server token code cannot also hide in the tokens the tests send.

export interface SignTestTokenOptions {
  /** Leave `exp` out of the payload, to test tokens issued before expiry existed. */
  omitExp?: boolean;
  /** Lifetime added to `nowSec` when the payload has no `exp`. Default 3600. */
  expiresInSec?: number;
  /** Clock override in seconds since epoch. Default: current time. */
  nowSec?: number;
}

function base64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function encodeJson(value: unknown): string {
  return base64url(new TextEncoder().encode(JSON.stringify(value)));
}

export async function signTestToken(
  payload: Record<string, unknown>,
  secret: string,
  opts: SignTestTokenOptions = {},
): Promise<string> {
  const claims: Record<string, unknown> = { ...payload };
  if (opts.omitExp) {
    delete claims.exp;
  } else if (claims.exp === undefined) {
    const now = opts.nowSec ?? Math.floor(Date.now() / 1000);
    claims.exp = now + (opts.expiresInSec ?? 3600);
  }
  const signingInput = `${encodeJson({ alg: "HS256", typ: "JWT" })}.${encodeJson(claims)}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput));
  return `${signingInput}.${base64url(new Uint8Array(signature))}`;
}
