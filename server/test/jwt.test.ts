import { describe, expect, it } from "bun:test";
import { getUser, MissingSecretError, misconfigured, signToken, verifyToken } from "../auth/jwt";
import { prodWithPendingDb } from "./d1Sqlite";

const SECRET = "unit-test-secret-not-used-anywhere-else";
const NOW = Date.UTC(2026, 10, 9, 12, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW_S = Math.floor(NOW / 1000);

function b64url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
}

// Independent HS256 signer, so the malformed-token cases do not depend on signToken.
// Every token it makes carries a valid HMAC-SHA256 signature over its header and payload,
// so only the claim or header check under test can reject it.
async function signRaw(header: object, payload: object, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const data = `${b64url(enc.encode(JSON.stringify(header)))}.${b64url(enc.encode(JSON.stringify(payload)))}`;
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
  return `${data}.${b64url(sig)}`;
}

function bearer(token?: string): Request {
  const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
  return new Request("https://satset.test/api/notes", { headers });
}

describe("signToken and verifyToken", () => {
  it("round trips sub and email and stays valid for 29 days", async () => {
    const token = await signToken({ sub: "user-1", email: "a@example.com" }, SECRET, NOW);
    expect(await verifyToken(token, SECRET, NOW + 29 * DAY_MS)).toEqual({ sub: "user-1", email: "a@example.com" });
  });

  it("rejects a token 31 days after signing", async () => {
    const token = await signToken({ sub: "user-1", email: "a@example.com" }, SECRET, NOW);
    expect(await verifyToken(token, SECRET, NOW + 31 * DAY_MS)).toBeNull();
  });

  it("rejects a correctly signed token without exp", async () => {
    const token = await signRaw({ alg: "HS256", typ: "JWT" }, { sub: "user-1", email: "a@example.com", iat: NOW_S }, SECRET);
    expect(await verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it("rejects a token signed with another secret", async () => {
    const token = await signToken({ sub: "user-1" }, "a-different-secret", NOW);
    expect(await verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it("rejects a header alg of none even when the HMAC is valid", async () => {
    const token = await signRaw({ alg: "none", typ: "JWT" }, { sub: "user-1", iat: NOW_S, exp: NOW_S + 3600 }, SECRET);
    expect(await verifyToken(token, SECRET, NOW)).toBeNull();
  });

  it("refuses an empty secret", async () => {
    await expect(signToken({ sub: "user-1" }, "", NOW)).rejects.toBeInstanceOf(MissingSecretError);
    const token = await signToken({ sub: "user-1" }, SECRET, NOW);
    await expect(verifyToken(token, "", NOW)).rejects.toBeInstanceOf(MissingSecretError);
  });
});

describe("getUser", () => {
  it("throws MissingSecretError without a secret, before reading the header", async () => {
    await expect(getUser(bearer(), { DB: prodWithPendingDb() })).rejects.toBeInstanceOf(MissingSecretError);
    await expect(getUser(bearer(), { JWT_SECRET: "", DB: prodWithPendingDb() })).rejects.toBeInstanceOf(MissingSecretError);
  });

  it("returns id and email for a valid bearer token", async () => {
    const token = await signToken({ sub: "user-1", email: "a@example.com" }, SECRET);
    expect(await getUser(bearer(token), { JWT_SECRET: SECRET, DB: prodWithPendingDb() })).toEqual({ id: "user-1", email: "a@example.com" });
  });

  it("returns null without a bearer token", async () => {
    expect(await getUser(bearer(), { JWT_SECRET: SECRET, DB: prodWithPendingDb() })).toBeNull();
  });
});

describe("misconfigured", () => {
  it("answers 500 with the missing_jwt_secret code", async () => {
    const res = misconfigured();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Server misconfigured", code: "missing_jwt_secret" });
  });
});
