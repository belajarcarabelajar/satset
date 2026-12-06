import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { onRequest } from "../../functions/api/auth/[[path]]";
import { resolveGoogleUser } from "../auth/googleLink";
import { RESEND_EMAILS_URL, SIGN_IN_URL } from "../email/resend";
import { d1FromSqlite, prodWithPendingSqlite } from "./d1Sqlite";

// CWE-204: a logged-out caller must not learn from signup, or from the requests that can follow
// it, whether an email already has an account.

const EMAIL = "pemilik@example.com";
const OWNER_PASSWORD = "pemilik-asli-456";
const PROBE_PASSWORD = "penebak-123";
const LONG_AGO = "2000-01-01T00:00:00.000Z";

interface SentMail {
  to: string[];
  subject: string;
  text: string;
  html: string;
}

let sent: SentMail[] = [];
let resendDown = false;
const realFetch = globalThis.fetch;
beforeEach(() => {
  sent = [];
  resendDown = false;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== RESEND_EMAILS_URL) throw new Error(`unexpected fetch ${url}`);
    if (resendDown) return Response.json({ message: "down" }, { status: 500 });
    sent.push(JSON.parse(String(init?.body)) as SentMail);
    return Response.json({ id: `mail-${sent.length}` });
  }) as unknown as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

async function post(sqlite: Database, route: string, body: Record<string, unknown>): Promise<Response> {
  const request = new Request(`https://satset.test/api/auth/${route}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return await onRequest({
    request,
    env: { DB: d1FromSqlite(sqlite), JWT_SECRET: "test", RESEND_API_KEY: "test-resend-key" },
  } as unknown as Parameters<typeof onRequest>[0]);
}

interface Seen {
  status: number;
  contentType: string | null;
  body: unknown;
}

async function seen(res: Response): Promise<Seen> {
  return { status: res.status, contentType: res.headers.get("Content-Type"), body: await res.json() };
}

function ageCooldowns(sqlite: Database): void {
  sqlite.query("UPDATE profiles SET verification_sent_at = ?").run(LONG_AGO);
}

// Everything but verification_sent_at, which the notice stamps as its cooldown.
function profileSnapshot(sqlite: Database): unknown {
  const row = sqlite.query("SELECT * FROM profiles WHERE lower(email) = ?").get(EMAIL) as Record<string, unknown> | null;
  if (!row) return null;
  const { verification_sent_at: _cooldown, ...rest } = row;
  return rest;
}

type Account = "unknown" | "verified password account" | "verified Google account";

// Builds the account the probe is aimed at, then forgets the mail it took to build it.
async function withAccount(account: Account): Promise<Database> {
  const sqlite = prodWithPendingSqlite();
  sent = [];
  resendDown = false;
  if (account === "verified password account") {
    await post(sqlite, "signup", { email: EMAIL, password: OWNER_PASSWORD });
    const token = /[?&]token=([A-Za-z0-9._-]+)/.exec(sent[0]?.text ?? "")?.[1];
    expect((await post(sqlite, "verify-email", { token, password: OWNER_PASSWORD })).status).toBe(200);
  }
  if (account === "verified Google account") {
    await resolveGoogleUser(d1FromSqlite(sqlite), { sub: "google-1", email: EMAIL, email_verified: true, name: "Pemilik" });
  }
  // The owner signed up long ago, so no cooldown from that is still running.
  ageCooldowns(sqlite);
  sent = [];
  return sqlite;
}

type Step = (sqlite: Database) => Promise<Seen | null>;
const signup: Step = async (sqlite) => await seen(await post(sqlite, "signup", { email: EMAIL, password: PROBE_PASSWORD }));
const resend: Step = async (sqlite) => await seen(await post(sqlite, "resend-verification", { email: EMAIL }));
// The probe logs in with the password it just signed up with, which matches only the profile
// that signup created for an unknown email.
const login: Step = async (sqlite) => await seen(await post(sqlite, "login", { email: EMAIL, password: PROBE_PASSWORD }));
const waitOutCooldown: Step = async (sqlite) => {
  ageCooldowns(sqlite);
  return null;
};

const SEQUENCES: Record<string, Step[]> = {
  "one signup": [signup],
  "two signups in a row": [signup, signup],
  "signup, then resend": [signup, resend],
  "signup, cooldown over, then two resends": [signup, waitOutCooldown, resend, resend],
  "signup, then login with the same password": [signup, login],
};

async function observe(account: Account, steps: Step[]): Promise<Seen[]> {
  const sqlite = await withAccount(account);
  const out: Seen[] = [];
  for (const step of steps) {
    const result = await step(sqlite);
    if (result) out.push(result);
  }
  return out;
}

const SIGNUP_ANSWER: Seen = {
  status: 201,
  contentType: "application/json",
  body: { verification_required: true, email: EMAIL, email_sent: true },
};

describe("signup does not reveal whether an email has an account", () => {
  it("answers an unknown email with 201 and the check-your-email body", async () => {
    expect(await observe("unknown", [signup])).toEqual([SIGNUP_ANSWER]);
  });

  for (const account of ["verified password account", "verified Google account"] as const) {
    for (const [name, steps] of Object.entries(SEQUENCES)) {
      it(`gives a ${account} the same answers as an unknown email for: ${name}`, async () => {
        const unknown = await observe("unknown", steps);
        expect(await observe(account, steps)).toEqual(unknown);
      });
    }
  }

  // A Resend outage is not the caller's doing, but answers that differ during one still tell
  // the addresses apart.
  for (const account of ["verified password account", "verified Google account"] as const) {
    it(`gives a ${account} the same answers as an unknown email for two signups while Resend is down`, async () => {
      const whileDown = async (who: Account) => {
        const sqlite = await withAccount(who);
        resendDown = true;
        return [await signup(sqlite), await signup(sqlite)];
      };
      const unknown = await whileDown("unknown");
      expect(unknown.map((answer) => (answer?.body as { email_sent: boolean }).email_sent)).toEqual([false, false]);
      expect(await whileDown(account)).toEqual(unknown);
    });
  }

  it("mails the verified owner a notice with a sign-in link and no verification token, and changes nothing", async () => {
    const sqlite = await withAccount("verified password account");
    const before = profileSnapshot(sqlite);

    await signup(sqlite);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
    expect(sent[0].text).toContain(SIGN_IN_URL);
    expect(sent[0].text).not.toContain("token=");
    expect(sent[0].html).not.toContain("token=");
    expect(profileSnapshot(sqlite)).toEqual(before);
    expect((await post(sqlite, "login", { email: EMAIL, password: OWNER_PASSWORD })).status).toBe(200);
  });

  it("mails the verified owner at most one notice per cooldown", async () => {
    const sqlite = await withAccount("verified password account");

    await signup(sqlite);
    await signup(sqlite);
    expect(sent).toHaveLength(1);

    ageCooldowns(sqlite);
    await signup(sqlite);
    expect(sent).toHaveLength(2);
  });

  // An unknown or verified email returns without a send, so a response that waited for Resend
  // would take longer exactly when the signup before it created a profile.
  it("answers resend-verification before the verification mail is sent", async () => {
    const sqlite = await withAccount("unknown");
    await signup(sqlite);
    ageCooldowns(sqlite);
    sent = [];
    let release = () => {};
    const resendHeld = new Promise<void>((resolve) => {
      release = resolve;
    });
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      await resendHeld;
      sent.push(JSON.parse(String(init?.body)) as SentMail);
      return Response.json({ id: "mail-held" });
    }) as unknown as typeof fetch;
    const background: Promise<unknown>[] = [];
    const request = new Request("https://satset.test/api/auth/resend-verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: EMAIL }),
    });
    try {
      const answered = onRequest({
        request,
        env: { DB: d1FromSqlite(sqlite), JWT_SECRET: "test", RESEND_API_KEY: "test-resend-key" },
        waitUntil: (promise: Promise<unknown>) => background.push(promise),
      } as unknown as Parameters<typeof onRequest>[0]);
      const res = await Promise.race([answered, new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000))]);

      expect(res?.status).toBe(200);
      expect(sent).toHaveLength(0);
    } finally {
      release();
      await Promise.all(background);
    }
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toEqual([EMAIL]);
  });

  it("derives the same number of password hashes for an unknown email and a verified one", async () => {
    const subtle = crypto.subtle;
    const realDeriveBits = subtle.deriveBits;
    let hashes = 0;
    const counted = async (account: Account): Promise<number> => {
      const sqlite = await withAccount(account);
      hashes = 0;
      await signup(sqlite);
      return hashes;
    };
    subtle.deriveBits = ((...args: Parameters<SubtleCrypto["deriveBits"]>) => {
      hashes++;
      return realDeriveBits.apply(subtle, args);
    }) as SubtleCrypto["deriveBits"];
    try {
      const unknown = await counted("unknown");
      expect(unknown).toBe(1);
      expect(await counted("verified password account")).toBe(unknown);
      expect(await counted("verified Google account")).toBe(unknown);
    } finally {
      subtle.deriveBits = realDeriveBits;
    }
  });
});
