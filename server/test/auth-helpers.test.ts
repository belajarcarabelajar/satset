import { afterEach, describe, expect, it } from "bun:test";
import { captchaRejected } from "../auth/captcha";
import { badRequest, jsonObject, jsonResponse } from "../auth/http";
import { RESEND_COOLDOWN_MS } from "../auth/mailClaim";
import { MIN_PASSWORD_LENGTH, hashPassword, sameHash } from "../auth/password";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function signupRequest(): Request {
  return new Request("https://satset.test/api/auth/signup", { method: "POST" });
}

describe("hashPassword", () => {
  // Computed with the hashPassword in functions/api/auth/[[path]].ts at 8442d3e, before the move.
  it("keeps the PBKDF2 output stored hashes were made with", async () => {
    expect(await hashPassword("rahasia-123", "korban@example.com")).toBe("V/y4xk44IybMkkvcnxmn2sS5lp6dSjhtuhQ83Er6fVs=");
  });

  it("keeps the minimum password length at 8", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8);
  });
});

describe("sameHash", () => {
  it("is true for equal strings", () => {
    expect(sameHash("abc123", "abc123")).toBe(true);
  });

  it("is false for strings of different length", () => {
    expect(sameHash("abc123", "abc1234")).toBe(false);
    expect(sameHash("abc123", "")).toBe(false);
  });

  it("is false for same-length strings that differ", () => {
    expect(sameHash("abc123", "abc124")).toBe(false);
  });
});

describe("captchaRejected", () => {
  it("lets the request through when no secret is set", async () => {
    expect(await captchaRejected(undefined, signupRequest(), undefined)).toBe(false);
  });

  it("rejects a missing token without calling Turnstile", async () => {
    let calls = 0;
    globalThis.fetch = (async () => {
      calls++;
      return new Response(JSON.stringify({ success: true }));
    }) as unknown as typeof fetch;
    expect(await captchaRejected("secret", signupRequest(), undefined)).toBe(true);
    expect(calls).toBe(0);
  });
});

describe("http helpers", () => {
  it("jsonObject treats null and arrays as an object with no fields", () => {
    expect(jsonObject(null)).toEqual({});
    expect(jsonObject([1])).toEqual({});
  });

  it("jsonResponse and badRequest answer with JSON", async () => {
    const ok = jsonResponse(201, { a: 1 });
    expect(ok.status).toBe(201);
    expect(ok.headers.get("Content-Type")).toBe("application/json");
    expect(await ok.json()).toEqual({ a: 1 });
    const bad = badRequest("Missing email");
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: "Missing email" });
  });

  it("keeps the resend cooldown at one minute", () => {
    expect(RESEND_COOLDOWN_MS).toBe(60_000);
  });
});
