import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { join } from "node:path";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { createVerificationToken } from "../auth/emailVerification";
import { resolveGoogleUser } from "../auth/googleLink";
import { signToken, verifyToken } from "../auth/jwt";
import { RESEND_EMAILS_URL } from "../email/resend";
import { d1FromSqlite, execSqlFile, migratedSqlite, prodWithPendingSqlite } from "./d1Sqlite";

const SECRET = "test";
const RESEND_KEY = "test-resend-key";
const EMAIL = "korban@example.com";
const PASSWORD = "rahasia-123";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

interface SentMail {
  to: string[];
  subject: string;
  text: string;
  html: string;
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

async function post(
  sqlite: Database,
  route: string,
  body: Record<string, unknown>,
  env: Record<string, unknown> = { RESEND_API_KEY: RESEND_KEY },
): Promise<Response> {
  const request = new Request(`https://satset.test/api/auth/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await onRequest({
    request,
    env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET, ...env },
  } as unknown as Parameters<typeof onRequest>[0]);
}

function linkToken(mail: SentMail): string {
  const token = /[?&]token=([A-Za-z0-9._-]+)/.exec(mail.text)?.[1];
  expect(token).toBeDefined();
  return token as string;
}

function profileRow(sqlite: Database, email: string) {
  return sqlite
    .query(
      "SELECT id, password_hash, email_verified, encryption_salt, display_name, phone_number FROM profiles WHERE lower(email) = ?",
    )
    .get(email) as {
    id: string;
    password_hash: string | null;
    email_verified: number;
    encryption_salt: string | null;
    display_name: string | null;
    phone_number: string | null;
  } | null;
}

describe("signup with email verification", () => {
  it("creates an unverified profile, returns no session, and mails a verification link", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();

    const res = await post(sqlite, "signup", { email: EMAIL, password: PASSWORD, display_name: "Korban" });

    expect(res.status).toBe(201);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    const row = profileRow(sqlite, EMAIL);
    expect(row?.email_verified).toBe(0);
    expect(text).not.toContain(row?.id as string);
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
    expect(sent[0].text).toContain("https://satset.belajarcarabelajar.com/auth/confirm?token=");
  });

  it("answers 503 and creates no profile when RESEND_API_KEY is missing", async () => {
    const sqlite = prodWithPendingSqlite();

    const res = await post(sqlite, "signup", { email: EMAIL, password: PASSWORD }, {});

    expect(res.status).toBe(503);
    expect(((await res.json()) as { code: string }).code).toBe("email_unavailable");
    expect(profileRow(sqlite, EMAIL)).toBeNull();
  });

  it("keeps the profile and reports email_sent false when Resend fails", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend(500);

    const res = await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: false });
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);
  });
});

describe("password login before and after verification", () => {
  it("refuses an unverified profile with the right password exactly like a wrong password", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });

    const res = await post(sqlite, "login", { email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "Invalid credentials" });
    expect(text).not.toContain("access_token");
  });

  it("still answers Invalid credentials for an unverified profile with a wrong password", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });

    const res = await post(sqlite, "login", { email: EMAIL, password: "salah-sekali" });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Invalid credentials" });
  });

  it("signs in after the emailed link is confirmed", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });

    const verify = await post(sqlite, "verify-email", { token: linkToken(sent[0]), password: PASSWORD });
    expect(verify.status).toBe(200);
    expect(await verify.json()).toEqual({ verified: true });

    const res = await post(sqlite, "login", { email: EMAIL, password: PASSWORD });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { session: { access_token: string } };
    expect((await verifyToken(json.session.access_token, SECRET))?.sub).toBe(profileRow(sqlite, EMAIL)?.id as string);
  });

  it("existing profiles count as verified once the migration runs, so their password login keeps working", async () => {
    const sqlite = migratedSqlite("0007");
    const signupDb = prodWithPendingSqlite();
    stubResend();
    await post(signupDb, "signup", { email: EMAIL, password: PASSWORD });
    const hash = profileRow(signupDb, EMAIL)?.password_hash as string;
    sqlite
      .query("INSERT INTO profiles (id, email, password_hash, forum_role, role) VALUES ('lama', ?, ?, 'member', 'user')")
      .run(EMAIL, hash);
    execSqlFile(sqlite, join(import.meta.dir, "..", "..", "migrations", "0007_profiles_email_verified.sql"));

    const res = await post(sqlite, "login", { email: EMAIL, password: PASSWORD });

    expect(res.status).toBe(200);
  });
});

describe("POST /api/auth/verify-email", () => {
  it("rejects a tampered token and a session JWT", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    const id = profileRow(sqlite, EMAIL)?.id as string;
    const token = linkToken(sent[0]);
    const tampered = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
    const session = await signToken({ sub: id, email: EMAIL }, SECRET);

    for (const bad of [tampered, session, "", "abc"]) {
      const res = await post(sqlite, "verify-email", { token: bad, password: PASSWORD });
      expect(res.status).toBe(400);
      expect(((await res.json()) as { code: string }).code).toBe("invalid_token");
    }
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);
  });

  it("rejects an expired token", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    const id = profileRow(sqlite, EMAIL)?.id as string;
    const old = await createVerificationToken({ sub: id, email: EMAIL }, SECRET, Date.now() - 3 * 24 * 60 * 60 * 1000);

    const res = await post(sqlite, "verify-email", { token: old, password: PASSWORD });

    expect(res.status).toBe(400);
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);
  });

  it("is not reachable with GET, so a mail scanner opening the link verifies nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    const request = new Request(`https://satset.test/api/auth/verify-email?token=${linkToken(sent[0])}`);

    const res = await onRequest({
      request,
      env: { DB: d1FromSqlite(sqlite), JWT_SECRET: SECRET },
    } as unknown as Parameters<typeof onRequest>[0]);

    expect(res.status).toBe(404);
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);
  });

  it("is not usable as a session token", async () => {
    const id = "some-id";
    const token = await createVerificationToken({ sub: id, email: EMAIL }, SECRET);
    expect(await verifyToken(token, SECRET)).toBeNull();
  });
});

describe("POST /api/auth/resend-verification", () => {
  it("mails a new link to an unverified profile, then sends nothing within the cooldown but answers the same 200", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    sqlite.query("UPDATE profiles SET verification_sent_at = '2000-01-01T00:00:00.000Z'").run();

    const first = await post(sqlite, "resend-verification", { email: "Korban@Example.com" });
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(2);
    expect(sent[1].to).toEqual([EMAIL]);

    const second = await post(sqlite, "resend-verification", { email: EMAIL });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(2);
  });

  it("answers the same for an unknown email and sends nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();

    const res = await post(sqlite, "resend-verification", { email: "tidak-ada@example.com" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(sent).toHaveLength(0);
  });

  it("refuses without a captcha token when Turnstile is configured", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();

    const res = await post(sqlite, "resend-verification", { email: EMAIL }, { RESEND_API_KEY: RESEND_KEY, TURNSTILE_SECRET_KEY: "x" });

    expect(res.status).toBe(400);
    expect(sent).toHaveLength(0);
  });
});

describe("Google login and an unverified password profile", () => {
  it("takes the profile over: clears the password and every field the signup supplied, and marks it verified", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();
    await post(sqlite, "signup", {
      email: EMAIL,
      password: PASSWORD,
      display_name: "Penyerang",
      phone_number: "0800",
      encryption_salt: "garam-penyerang",
    });
    const before = profileRow(sqlite, EMAIL);

    const result = await resolveGoogleUser(d1FromSqlite(sqlite), {
      sub: "g-korban",
      email: EMAIL,
      email_verified: true,
      name: "Korban Asli",
    });

    expect(result).toEqual({ userId: before?.id as string });
    const after = profileRow(sqlite, EMAIL);
    expect(after?.password_hash).toBeNull();
    expect(after?.encryption_salt).toBeNull();
    expect(after?.phone_number).toBeNull();
    expect(after?.display_name).toBe("Korban Asli");
    expect(after?.email_verified).toBe(1);

    const login = await post(sqlite, "login", { email: EMAIL, password: PASSWORD });
    expect(login.status).toBe(400);
  });

  it("links a verified password profile and keeps its password", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    await post(sqlite, "verify-email", { token: linkToken(sent[0]), password: PASSWORD });
    const before = profileRow(sqlite, EMAIL);

    const result = await resolveGoogleUser(d1FromSqlite(sqlite), { sub: "g", email: EMAIL, email_verified: true });

    expect(result).toEqual({ userId: before?.id as string });
    expect(profileRow(sqlite, EMAIL)?.password_hash).toBe(before?.password_hash as string);
  });
});

describe("signup over an unverified profile with the same email", () => {
  const ATTACKER_PASSWORD = "penyerang-123";
  const VICTIM_PASSWORD = "pemilik-asli-456";

  it("lets the real owner take the squatted profile over, so only the owner's password works after verifying", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", {
      email: EMAIL,
      password: ATTACKER_PASSWORD,
      encryption_salt: "garam-penyerang",
      display_name: "Penyerang",
      phone_number: "0800",
    });
    sqlite.query("UPDATE profiles SET verification_sent_at = '2000-01-01T00:00:00.000Z'").run();

    const res = await post(sqlite, "signup", { email: EMAIL, password: VICTIM_PASSWORD, encryption_salt: "garam-pemilik" });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    expect(sent).toHaveLength(2);
    const row = profileRow(sqlite, EMAIL);
    expect(row?.encryption_salt).toBe("garam-pemilik");
    expect(row?.display_name).toBeNull();
    expect(row?.phone_number).toBeNull();

    expect((await post(sqlite, "verify-email", { token: linkToken(sent[1]), password: VICTIM_PASSWORD })).status).toBe(200);
    expect((await post(sqlite, "login", { email: EMAIL, password: VICTIM_PASSWORD })).status).toBe(200);
    const attacker = await post(sqlite, "login", { email: EMAIL, password: ATTACKER_PASSWORD });
    expect(attacker.status).toBe(400);
    expect(await attacker.json()).toEqual({ error: "Invalid credentials" });
  });

  it("still overwrites the squatted password inside the resend cooldown, without sending a second mail", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: ATTACKER_PASSWORD });

    const res = await post(sqlite, "signup", { email: EMAIL, password: VICTIM_PASSWORD });

    // email_sent stays true: reporting the cooldown would tell this profile apart from a new address.
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    expect(sent).toHaveLength(1);
    expect((await post(sqlite, "verify-email", { token: linkToken(sent[0]), password: VICTIM_PASSWORD })).status).toBe(200);
    expect((await post(sqlite, "login", { email: EMAIL, password: VICTIM_PASSWORD })).status).toBe(200);
    expect((await post(sqlite, "login", { email: EMAIL, password: ATTACKER_PASSWORD })).status).toBe(400);
  });

  it("answers a verified profile like a new signup, mails the owner a notice without a link, and changes nothing", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    await post(sqlite, "verify-email", { token: linkToken(sent[0]), password: PASSWORD });
    sqlite.query("UPDATE profiles SET verification_sent_at = '2000-01-01T00:00:00.000Z'").run();
    const before = profileRow(sqlite, EMAIL);

    const res = await post(sqlite, "signup", { email: EMAIL, password: "lain-sama-sekali" });

    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ verification_required: true, email: EMAIL, email_sent: true });
    expect(profileRow(sqlite, EMAIL)).toEqual(before);
    expect(sent).toHaveLength(2);
    expect(sent[1].to).toEqual([EMAIL]);
    expect(sent[1].text).not.toContain("token=");
    expect((await post(sqlite, "login", { email: EMAIL, password: PASSWORD })).status).toBe(200);
  });
});

describe("resend after a failed send", () => {
  it("gives the cooldown back when Resend fails, so an immediate retry can send", async () => {
    const sqlite = prodWithPendingSqlite();
    stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });
    sqlite.query("UPDATE profiles SET verification_sent_at = '2000-01-01T00:00:00.000Z'").run();
    stubResend(500);

    await post(sqlite, "resend-verification", { email: EMAIL });
    const sent = stubResend();
    const retry = await post(sqlite, "resend-verification", { email: EMAIL });

    expect(retry.status).toBe(200);
    expect(sent).toHaveLength(1);
  });
});

describe("verify-email checks the password the profile holds when the link is used", () => {
  const VICTIM_PASSWORD = "pemilik-asli-456";
  const ATTACKER_PASSWORD = "penyerang-123";

  it("refuses an earlier link with the victim's password after an attacker took the unverified profile over", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: VICTIM_PASSWORD, encryption_salt: "garam-pemilik" });
    const earlierLink = linkToken(sent[0]);
    await post(sqlite, "signup", { email: EMAIL, password: ATTACKER_PASSWORD, encryption_salt: "garam-penyerang" });

    const res = await post(sqlite, "verify-email", { token: earlierLink, password: VICTIM_PASSWORD });

    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe("wrong_password");
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);

    const knowing = await post(sqlite, "verify-email", { token: earlierLink, password: ATTACKER_PASSWORD });
    expect(knowing.status).toBe(200);
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(1);
  });

  it("refuses a missing password", async () => {
    const sqlite = prodWithPendingSqlite();
    const sent = stubResend();
    await post(sqlite, "signup", { email: EMAIL, password: PASSWORD });

    const res = await post(sqlite, "verify-email", { token: linkToken(sent[0]) });

    expect(res.status).toBe(400);
    expect(((await res.json()) as { code: string }).code).toBe("wrong_password");
    expect(profileRow(sqlite, EMAIL)?.email_verified).toBe(0);
  });
});
