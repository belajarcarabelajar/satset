import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { createVerificationToken } from "../auth/emailVerification";
import { getUser, signToken } from "../auth/jwt";
import { createLinkToken } from "../auth/linkToken";
import { hashPassword } from "../auth/password";
import { RESEND_EMAILS_URL } from "../email/resend";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const SECRET = "account-update-test-secret";
const RESEND_KEY = "test-resend-key";
const USER_ID = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const OTHER_ID = "00000000-0000-4000-8000-000000000002";
const GOOGLE_ID = "00000000-0000-4000-8000-000000000003";
const EMAIL = "pemilik@example.com";
const NEW_EMAIL = "baru@example.com";
const PASSWORD = "rahasia-123";
const NEW_PASSWORD = "rahasia-baru-456";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface SentMail {
  to: string[];
  subject: string;
  text: string;
}

// Holds every Resend call open until release(), so a test can see whether the response waited for it.
function gatedResend(status = 200): { sent: SentMail[]; finished: () => number; release: () => void } {
  const sent: SentMail[] = [];
  let done = 0;
  let open: () => void = () => {};
  const gate = new Promise<void>((resolve) => {
    open = resolve;
  });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    sent.push(JSON.parse(String(init?.body)) as SentMail);
    await gate;
    done += 1;
    return status === 200 ? Response.json({ id: `mail-${sent.length}` }) : Response.json({ message: "no" }, { status });
  }) as unknown as typeof fetch;
  return { sent, finished: () => done, release: () => open() };
}

function stubResend(status = 200): SentMail[] {
  const sent: SentMail[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    sent.push(JSON.parse(String(init?.body)) as SentMail);
    return status === 200 ? Response.json({ id: `mail-${sent.length}` }) : Response.json({ message: "no" }, { status });
  }) as unknown as typeof fetch;
  return sent;
}

async function seed(sqlite: Database, id: string, email: string, password: string | null = PASSWORD): Promise<void> {
  const hash = password === null ? null : await hashPassword(password, email);
  sqlite
    .query(
      "INSERT INTO profiles (id, email, password_hash, display_name, role, forum_role, blog_role, created_at, updated_at, email_verified) VALUES (?, ?, ?, 'Pemilik', 'user', 'member', 'reader', '2026-12-01', '2026-12-01', 1)",
    )
    .run(id, email, hash);
}

function addLegacyNote(sqlite: Database, userId: string): void {
  sqlite
    .query(
      "INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, created_at, updated_at, encrypted, encryption_version) VALUES ('00000000-0000-4000-8000-0000000000aa', ?, 'v2|a|b|c', 'v2|d|e|f', 0, '[]', 0, 1, '2026-01-01', '2026-01-01', 1, 'v2')",
    )
    .run(userId);
}

function env(sqlite: Database, extra: Record<string, unknown> = { RESEND_API_KEY: RESEND_KEY }) {
  return { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...extra };
}

async function post(
  sqlite: Database,
  route: string,
  body: unknown,
  token: string | null = null,
  extra?: Record<string, unknown>,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const request = new Request(`https://satset.test/api/auth/${route}`, { method: "POST", headers, body: JSON.stringify(body) });
  return await onRequest({ request, env: env(sqlite, extra), waitUntil } as unknown as Parameters<typeof onRequest>[0]);
}

// Signed 10 s in the past, so a revoke at "now" must reject it.
const oldToken = (id = USER_ID, email = EMAIL) => signToken({ sub: id, email }, SECRET, Date.now() - 10_000);

async function sessionUser(sqlite: Database, token: string) {
  const request = new Request("https://satset.test/api/db", { headers: { Authorization: `Bearer ${token}` } });
  return await getUser(request, env(sqlite));
}

async function codeOf(res: Response): Promise<string | undefined> {
  return ((await res.json()) as { code?: string }).code;
}

function linkToken(mail: SentMail): string {
  const token = /\?token=([A-Za-z0-9._-]+)/.exec(mail.text)?.[1];
  expect(token).toBeDefined();
  return token as string;
}

function profile(sqlite: Database, id = USER_ID) {
  return sqlite.query("SELECT email, password_hash, email_verified FROM profiles WHERE id = ?").get(id) as {
    email: string;
    password_hash: string | null;
    email_verified: number;
  };
}

const login = (sqlite: Database, email: string, password: string) => post(sqlite, "login", { email, password });

async function requestChange(sqlite: Database, email = NEW_EMAIL, waitUntil?: (promise: Promise<unknown>) => void): Promise<Response> {
  return await post(sqlite, "update-user", { email, currentPassword: PASSWORD }, await oldToken(), undefined, waitUntil);
}

// Resolves to null when the response is still pending after the given time.
async function within(pending: Promise<Response>, ms: number): Promise<Response | null> {
  return await Promise.race([pending, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
}

describe("POST /api/auth/update-user", () => {
  it("answers 401 without a valid Bearer token", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);

    for (const token of [null, "not.a.token"]) {
      const res = await post(sqlite, "update-user", { password: NEW_PASSWORD, currentPassword: PASSWORD }, token);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: "Unauthorized" });
    }
  });

  it("answers 400 for a body that is not an object", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);

    const res = await post(sqlite, "update-user", null, await oldToken());

    expect(res.status).toBe(400);
  });
});

describe("update-user: password change", () => {
  it("refuses a wrong current password and keeps the hash", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const before = profile(sqlite).password_hash;

    const res = await post(sqlite, "update-user", { password: NEW_PASSWORD, currentPassword: "salah-sekali" }, await oldToken());

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("wrong_password");
    expect(profile(sqlite).password_hash).toBe(before);
  });

  it("refuses a missing current password", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);

    const res = await post(sqlite, "update-user", { password: NEW_PASSWORD }, await oldToken());

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("wrong_password");
  });

  it("refuses a password shorter than 8 characters", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const before = profile(sqlite).password_hash;

    const res = await post(sqlite, "update-user", { password: "pendek7", currentPassword: PASSWORD }, await oldToken());

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("weak_password");
    expect(profile(sqlite).password_hash).toBe(before);
  });

  it("writes the new hash, revokes older tokens and returns a fresh session shaped like login", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const old = await oldToken();
    const before = profile(sqlite).password_hash;

    const res = await post(sqlite, "update-user", { password: NEW_PASSWORD, currentPassword: PASSWORD }, old);

    expect(res.status).toBe(200);
    const { session } = (await res.json()) as { session: { access_token: string } };
    expect(session).toEqual({
      access_token: expect.any(String),
      token_type: "bearer",
      expires_in: 2592000,
      user: { id: USER_ID, email: EMAIL, user_metadata: { display_name: "Pemilik" } },
    });
    expect(profile(sqlite).password_hash).not.toBe(before);
    expect(await sessionUser(sqlite, session.access_token)).toEqual({ id: USER_ID, email: EMAIL });
    expect(await sessionUser(sqlite, old)).toBeNull();
    expect((await login(sqlite, EMAIL, NEW_PASSWORD)).status).toBe(200);
    expect((await login(sqlite, EMAIL, PASSWORD)).status).toBe(400);
  });
});

describe("update-user: email change request", () => {
  it("refuses a Google-only profile with no_password", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, GOOGLE_ID, "google@example.com", null);
    const sent = stubResend();

    const res = await post(sqlite, "update-user", { email: NEW_EMAIL, currentPassword: PASSWORD }, await oldToken(GOOGLE_ID, "google@example.com"));

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("no_password");
    expect(sent).toHaveLength(0);
  });

  it("refuses a wrong current password", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const sent = stubResend();

    const res = await post(sqlite, "update-user", { email: NEW_EMAIL, currentPassword: "salah-sekali" }, await oldToken());

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("wrong_password");
    expect(sent).toHaveLength(0);
  });

  it("refuses an invalid address", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    stubResend();

    for (const email of ["bukan-email", `${"a".repeat(250)}@example.com`]) {
      const res = await requestChange(sqlite, email);
      expect(res.status).toBe(400);
      expect(await codeOf(res)).toBe("invalid_email");
    }
  });

  it("refuses the current address, compared case-insensitively", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const sent = stubResend();

    const res = await requestChange(sqlite, " Pemilik@Example.COM ");

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("same_email");
    expect(sent).toHaveLength(0);
  });

  it("refuses with 409 legacy_notes while a note still holds pre-v3 ciphertext", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    addLegacyNote(sqlite, USER_ID);
    const sent = stubResend();

    const res = await requestChange(sqlite);

    expect(res.status).toBe(409);
    expect(await codeOf(res)).toBe("legacy_notes");
    expect(sent).toHaveLength(0);
  });

  it("answers 503 email_unavailable without a Resend key", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);

    const res = await post(sqlite, "update-user", { email: NEW_EMAIL, currentPassword: PASSWORD }, await oldToken(), {});

    expect(res.status).toBe(503);
    expect(await codeOf(res)).toBe("email_unavailable");
  });

  it("answers a free and a taken address identically and mails an ec1 link only to the free new address", async () => {
    const free = prodWithPendingSqlite();
    await seed(free, USER_ID, EMAIL);
    const taken = prodWithPendingSqlite();
    await seed(taken, USER_ID, EMAIL);
    await seed(taken, OTHER_ID, NEW_EMAIL);

    const freeSent = stubResend();
    const freeRes = await requestChange(free, "Baru@Example.com");
    const takenSent = stubResend();
    const takenRes = await requestChange(taken, "Baru@Example.com");

    expect(freeRes.status).toBe(200);
    expect(takenRes.status).toBe(freeRes.status);
    const freeBody = await freeRes.text();
    // toEqual is exact on keys, so this also proves the old send-result field is gone.
    expect(JSON.parse(freeBody)).toEqual({ email_change_pending: true });
    expect(await takenRes.text()).toBe(freeBody);
    expect(takenSent).toHaveLength(0);
    expect(freeSent).toHaveLength(1);
    expect(freeSent[0].to).toEqual([NEW_EMAIL]);
    expect(freeSent[0].text).toContain("https://satset.belajarcarabelajar.com/auth/confirm?token=ec1.");
    expect(profile(free).email).toBe(EMAIL);
  });

  it("answers 429 cooldown to a second request within 60 s, for a taken address too", async () => {
    for (const takenAddress of [false, true]) {
      const sqlite = prodWithPendingSqlite();
      await seed(sqlite, USER_ID, EMAIL);
      if (takenAddress) await seed(sqlite, OTHER_ID, NEW_EMAIL);
      const sent = stubResend();
      expect((await requestChange(sqlite)).status).toBe(200);

      const second = await requestChange(sqlite);

      expect(second.status).toBe(429);
      expect(await codeOf(second)).toBe("cooldown");
      expect(sent).toHaveLength(takenAddress ? 0 : 1);
    }
  });

  it("answers before the confirmation mail is sent and sends it in waitUntil", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const resend = gatedResend();
    const background: Promise<unknown>[] = [];
    const pending = requestChange(sqlite, NEW_EMAIL, (promise) => background.push(promise));

    try {
      const res = await within(pending, 3000);

      expect(res).not.toBeNull();
      expect(res?.status).toBe(200);
      expect(await res?.json()).toEqual({ email_change_pending: true });
      expect(resend.finished()).toBe(0);
      expect(background).toHaveLength(1);
    } finally {
      resend.release();
      await pending;
    }
    await Promise.all(background);
    expect(resend.finished()).toBe(1);
    expect(resend.sent).toHaveLength(1);
    expect(resend.sent[0].to).toEqual([NEW_EMAIL]);
    expect(resend.sent[0].text).toContain("token=ec1.");
  });

  it("gives the cooldown back when the background send fails, so the next request is not 429", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const resend = gatedResend(500);
    const background: Promise<unknown>[] = [];
    const collect = (promise: Promise<unknown>) => background.push(promise);
    const pending = requestChange(sqlite, NEW_EMAIL, collect);

    try {
      const first = await within(pending, 3000);
      expect(first?.status).toBe(200);
      expect(await first?.json()).toEqual({ email_change_pending: true });
      // The claim is held while the send is still in flight.
      expect((await within(requestChange(sqlite, NEW_EMAIL, collect), 3000))?.status).toBe(429);
    } finally {
      resend.release();
      await pending;
    }
    await Promise.all(background);

    const retry = await requestChange(sqlite, NEW_EMAIL, collect);
    await Promise.all(background);

    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ email_change_pending: true });
  });
});

describe("POST /api/auth/confirm-email-change", () => {
  async function mailedLink(sqlite: Database): Promise<{ token: string; sent: SentMail[] }> {
    const sent = stubResend();
    expect((await requestChange(sqlite)).status).toBe(200);
    return { token: linkToken(sent[0]), sent };
  }

  it("refuses a wrong password and changes nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { token } = await mailedLink(sqlite);

    const res = await post(sqlite, "confirm-email-change", { token, password: "salah-sekali" });

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("wrong_password");
    expect(profile(sqlite).email).toBe(EMAIL);
  });

  it("moves the account to the new address, revokes tokens and notifies the old address", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const old = await oldToken();
    const { token, sent } = await mailedLink(sqlite);

    const res = await post(sqlite, "confirm-email-change", { token, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ changed: true });
    expect(profile(sqlite).email).toBe(NEW_EMAIL);
    expect(profile(sqlite).email_verified).toBe(1);
    expect((await login(sqlite, NEW_EMAIL, PASSWORD)).status).toBe(200);
    expect((await login(sqlite, EMAIL, PASSWORD)).status).toBe(400);
    expect(await sessionUser(sqlite, old)).toBeNull();
    expect(sent).toHaveLength(2);
    expect(sent[1].to).toEqual([EMAIL]);
    expect(sent[1].text).toContain(NEW_EMAIL);
    expect(sent[1].text).not.toContain("token=");
  });

  it("still succeeds when the notice to the old address fails", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { token } = await mailedLink(sqlite);
    stubResend(500);

    const res = await post(sqlite, "confirm-email-change", { token, password: PASSWORD });

    expect(res.status).toBe(200);
    expect(profile(sqlite).email).toBe(NEW_EMAIL);
  });

  it("kills the link once the password changes", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { token } = await mailedLink(sqlite);
    const change = await post(sqlite, "update-user", { password: NEW_PASSWORD, currentPassword: PASSWORD }, await oldToken());
    expect(change.status).toBe(200);

    const res = await post(sqlite, "confirm-email-change", { token, password: NEW_PASSWORD });

    expect(res.status).toBe(400);
    expect(await codeOf(res)).toBe("invalid_token");
    expect(profile(sqlite).email).toBe(EMAIL);
  });

  it("answers 409 email_taken when another profile took the address after the request", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { token } = await mailedLink(sqlite);
    await seed(sqlite, OTHER_ID, "BARU@example.com");

    const res = await post(sqlite, "confirm-email-change", { token, password: PASSWORD });

    expect(res.status).toBe(409);
    expect(await codeOf(res)).toBe("email_taken");
    expect(profile(sqlite).email).toBe(EMAIL);
  });

  it("answers 409 legacy_notes when a pre-v3 note appeared after the request", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const { token } = await mailedLink(sqlite);
    addLegacyNote(sqlite, USER_ID);

    const res = await post(sqlite, "confirm-email-change", { token, password: PASSWORD });

    expect(res.status).toBe(409);
    expect(await codeOf(res)).toBe("legacy_notes");
    expect(profile(sqlite).email).toBe(EMAIL);
  });

  it("refuses ev1 and pr1 tokens and garbage", async () => {
    const sqlite = prodWithPendingSqlite();
    await seed(sqlite, USER_ID, EMAIL);
    const row = profile(sqlite);
    const ev1 = await createVerificationToken({ sub: USER_ID, email: NEW_EMAIL }, SECRET);
    const pr1 = await createLinkToken("password-reset", { sub: USER_ID, email: NEW_EMAIL }, `${row.email}.${row.password_hash}`, SECRET);

    for (const token of [ev1, pr1, "", "ec1.abc"]) {
      const res = await post(sqlite, "confirm-email-change", { token, password: PASSWORD });
      expect(res.status).toBe(400);
      expect(await codeOf(res)).toBe("invalid_token");
    }
    expect(profile(sqlite).email).toBe(EMAIL);
  });
});
