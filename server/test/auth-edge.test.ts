import { afterEach, describe, expect, it, spyOn } from "bun:test";
import { onRequest } from "../../functions/api/auth/[[path]]";
import type { DbPort } from "../db/port";
import { d1FromSqlite, migratedSqlite, prodWithPendingDb as freshDb } from "./d1Sqlite";

async function postRaw(
  db: DbPort,
  route: "signup" | "login",
  rawBody: string,
  extraEnv: Record<string, string> = {},
): Promise<Response> {
  const request = new Request(`https://satset.test/api/auth/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: rawBody,
  });
  return await onRequest({
    request,
    env: { DB: db, JWT_SECRET: "test", ...extraEnv },
  } as unknown as Parameters<typeof onRequest>[0]);
}

const NON_OBJECT_BODIES = ["null", "42", "[]", '"teks"', "true"];

describe("auth routes given a JSON body that is not an object", () => {
  for (const raw of NON_OBJECT_BODIES) {
    it(`signup answers 400 Missing required fields for ${raw}`, async () => {
      const res = await postRaw(freshDb(), "signup", raw);

      expect(res.status).toBe(400);
      expect(res.headers.get("Content-Type") ?? "").toContain("application/json");
      expect(await res.json()).toEqual({ error: "Missing required fields" });
    });

    it(`login answers 400 Missing email or password for ${raw}`, async () => {
      const res = await postRaw(freshDb(), "login", raw);

      expect(res.status).toBe(400);
      expect(res.headers.get("Content-Type") ?? "").toContain("application/json");
      expect(await res.json()).toEqual({ error: "Missing email or password" });
    });
  }
});

// The stored hash format: PBKDF2-SHA256, 100000 iterations, salt = the email as stored, base64.
async function storedHash(password: string, salt: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}

async function insertProfile(db: DbPort, id: string, email: string, passwordHash: string | null): Promise<void> {
  await db
    .prepare(
      "INSERT INTO profiles (id, email, password_hash, forum_role, role, blog_role) VALUES (?, ?, ?, 'member', 'user', 'reader')",
    )
    .bind(id, email, passwordHash)
    .run();
}

async function loginAs(db: DbPort, email: string, password: string): Promise<Response> {
  return await postRaw(db, "login", JSON.stringify({ email, password }));
}

// Such twins predate migration 0010, which refuses them, so these databases stop before it.
const legacyTwinDb = (): DbPort => d1FromSqlite(migratedSqlite("0010"));

describe("POST /api/auth/login with profiles that differ only in email case", () => {
  for (const googleHash of ["", null]) {
    it(`signs in to the password profile when the email is typed in the case of a Google-only profile (hash ${JSON.stringify(googleHash)})`, async () => {
      const db = legacyTwinDb();
      // Inserted first so neither the exact-case order nor the row order can pick the password row.
      await insertProfile(db, "google-only-id", "Kembar@Example.com", googleHash);
      await insertProfile(db, "password-id", "kembar@example.com", await storedHash("rahasia-123", "kembar@example.com"));

      const res = await loginAs(db, "Kembar@Example.com", "rahasia-123");

      expect(res.status).toBe(200);
      const json = (await res.json()) as { session: { user: { id: string } } };
      expect(json.session.user.id).toBe("password-id");
    });
  }

  it("still prefers the exact-case match when both profiles have a password", async () => {
    const db = legacyTwinDb();
    // The other-case row goes first so only the exact-case order can pick the typed one.
    await insertProfile(db, "lower-id", "dua@example.com", await storedHash("sandi-lain", "dua@example.com"));
    await insertProfile(db, "exact-id", "Dua@Example.com", await storedHash("sandi-tepat", "Dua@Example.com"));

    const res = await loginAs(db, "Dua@Example.com", "sandi-tepat");

    expect(res.status).toBe(200);
    const json = (await res.json()) as { session: { user: { id: string } } };
    expect(json.session.user.id).toBe("exact-id");
  });
});

describe("POST /api/auth/signup password length", () => {
  it("refuses a password shorter than 8 characters with 400 and creates no profile", async () => {
    const db = freshDb();

    const res = await postRaw(db, "signup", JSON.stringify({ email: "pendek@example.com", password: "1234567" }));

    expect(res.status).toBe(400);
    const row = await db.prepare("SELECT id FROM profiles WHERE email = ?").bind("pendek@example.com").first();
    expect(row).toBeNull();
  });
});

describe("POST /api/auth/login without leaking which emails exist", () => {
  it("answers an unknown email and a wrong password with the same status and body", async () => {
    const db = freshDb();
    await insertProfile(db, "ada-id", "ada@example.com", await storedHash("rahasia-123", "ada@example.com"));

    const unknown = await loginAs(db, "tidak-ada@example.com", "rahasia-123");
    const wrong = await loginAs(db, "ada@example.com", "salah-sandi");

    expect(unknown.status).toBe(400);
    expect(wrong.status).toBe(unknown.status);
    expect(await wrong.text()).toBe(await unknown.text());
  });

  it("derives a password hash for an unknown email too, so the answer takes as long", async () => {
    const db = freshDb();
    const derive = spyOn(crypto.subtle, "deriveBits");
    try {
      const res = await loginAs(db, "tidak-ada@example.com", "rahasia-123");

      expect(res.status).toBe(400);
      expect(derive).toHaveBeenCalledTimes(1);
    } finally {
      derive.mockRestore();
    }
  });
});

describe("auth routes with TURNSTILE_SECRET_KEY set", () => {
  const SECRET_ENV = { TURNSTILE_SECRET_KEY: "turnstile-test-secret", RESEND_API_KEY: "test-resend-key" };
  const originalFetch = globalThis.fetch;
  let verifyCalls: { url: string; body: string }[] = [];

  function mockSiteverify(success: boolean): void {
    verifyCalls = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      // A successful signup also mails a verification link; that call is not a captcha check.
      if (String(input) === "https://api.resend.com/emails") return Response.json({ id: "mail-1" });
      verifyCalls.push({ url: String(input), body: String(init?.body ?? "") });
      return new Response(JSON.stringify({ success }), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as typeof fetch;
  }

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("refuses a signup without a captcha token with 400 and creates no profile", async () => {
    mockSiteverify(true);
    const db = freshDb();

    const res = await postRaw(db, "signup", JSON.stringify({ email: "cap@example.com", password: "rahasia-123" }), SECRET_ENV);

    expect(res.status).toBe(400);
    expect(await db.prepare("SELECT id FROM profiles WHERE email = ?").bind("cap@example.com").first()).toBeNull();
  });

  it("refuses a signup whose captcha token Turnstile rejects", async () => {
    mockSiteverify(false);
    const db = freshDb();

    const res = await postRaw(
      db,
      "signup",
      JSON.stringify({ email: "cap@example.com", password: "rahasia-123", captchaToken: "palsu" }),
      SECRET_ENV,
    );

    expect(res.status).toBe(400);
    expect(verifyCalls).toHaveLength(1);
    expect(await db.prepare("SELECT id FROM profiles WHERE email = ?").bind("cap@example.com").first()).toBeNull();
  });

  it("accepts a signup whose captcha token Turnstile confirms, sending the secret and token to siteverify", async () => {
    mockSiteverify(true);

    const res = await postRaw(
      freshDb(),
      "signup",
      JSON.stringify({ email: "cap@example.com", password: "rahasia-123", captchaToken: "asli" }),
      SECRET_ENV,
    );

    expect(res.status).toBe(201);
    expect(verifyCalls).toHaveLength(1);
    expect(verifyCalls[0].url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const sent = new URLSearchParams(verifyCalls[0].body);
    expect(sent.get("secret")).toBe("turnstile-test-secret");
    expect(sent.get("response")).toBe("asli");
  });

  it("refuses a login without a captcha token and accepts one with a confirmed token", async () => {
    mockSiteverify(true);
    const db = freshDb();
    await insertProfile(db, "cap-id", "cap@example.com", await storedHash("rahasia-123", "cap@example.com"));

    const without = await postRaw(db, "login", JSON.stringify({ email: "cap@example.com", password: "rahasia-123" }), SECRET_ENV);
    const withToken = await postRaw(
      db,
      "login",
      JSON.stringify({ email: "cap@example.com", password: "rahasia-123", captchaToken: "asli" }),
      SECRET_ENV,
    );

    expect(without.status).toBe(400);
    expect(withToken.status).toBe(200);
  });

  it("does not call siteverify when the secret is absent", async () => {
    mockSiteverify(false);

    const res = await postRaw(freshDb(), "signup", JSON.stringify({ email: "lokal@example.com", password: "rahasia-123" }), {
      RESEND_API_KEY: "test-resend-key",
    });

    expect(res.status).toBe(201);
    expect(verifyCalls).toHaveLength(0);
  });
});
