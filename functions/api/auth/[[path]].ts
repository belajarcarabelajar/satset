import { DEFAULT_PROFILE_ROLES, normalizeEmail, resolveGoogleUser, type GoogleUserInfo } from "../../../server/auth/googleLink";
import { getUser, misconfigured, revokeTokens, signToken } from "../../../server/auth/jwt";
import { createVerificationToken, readVerificationToken } from "../../../server/auth/emailVerification";
import { accountExistsEmail, sendEmail, verificationEmail } from "../../../server/email/resend";

// Only the error name is logged: a body parse error message can quote the request body,
// which holds the password.
function internalError(route: string, error: unknown, headers: Record<string, string> = {}): Response {
  console.log(`[api/auth] ${route} failed:`, error instanceof Error ? error.name : typeof error);
  return new Response(JSON.stringify({ error: "Internal error", code: "internal" }), {
    status: 500,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

// JSON.stringify leaves "</script>" intact, which would end the inline script early.
function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

// Destructuring a JSON null throws, which used to surface as a 500; a body that is not an
// object counts as one with no fields so the missing-field 400 answers it.
function jsonObject(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

interface Env {
  DB: D1Database;
  JWT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  RESEND_API_KEY?: string;
}

const RESEND_COOLDOWN_MS = 60 * 1000;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const emailUnavailable = () =>
  jsonResponse(503, { error: "Email verification is not available right now", code: "email_unavailable" });

// A Resend failure is reported as false, never thrown: the profile already exists and the user
// can ask for a new link.
async function sendVerification(apiKey: string, secret: string, userId: string, email: string): Promise<boolean> {
  try {
    const token = await createVerificationToken({ sub: userId, email }, secret);
    await sendEmail(apiKey, verificationEmail(email, token));
    return true;
  } catch (error) {
    console.log("[api/auth] verification email failed:", error instanceof Error ? error.name : typeof error);
    return false;
  }
}

async function sendAccountExists(apiKey: string, email: string): Promise<boolean> {
  try {
    await sendEmail(apiKey, accountExistsEmail(email));
    return true;
  } catch (error) {
    console.log("[api/auth] account notice email failed:", error instanceof Error ? error.name : typeof error);
    return false;
  }
}

const MIN_PASSWORD_LENGTH = 8;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

function badRequest(error: string): Response {
  return new Response(JSON.stringify({ error }), {
    status: 400,
    headers: { "Content-Type": "application/json" }
  });
}

// Without a secret (local dev, tests) the check is off so nothing breaks before the owner sets it.
// A network failure counts as a failed check.
async function captchaRejected(env: Env, request: Request, token: unknown): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!secret) return false;
  if (typeof token !== "string" || !token) return true;
  const form = new URLSearchParams({ secret, response: token });
  const ip = request.headers.get("CF-Connecting-IP");
  if (ip) form.set("remoteip", ip);
  try {
    const res = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body: form });
    const outcome = (await res.json()) as { success?: boolean };
    return outcome.success !== true;
  } catch {
    return true;
  }
}

// Compares every character so the time taken does not reveal how much of the hash matched.
function sameHash(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ (i < b.length ? b.charCodeAt(i) : 0);
  }
  return diff === 0;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(password);
  const saltBytes = encoder.encode(salt);
  const baseKey = await crypto.subtle.importKey(
    "raw",
    passwordBytes,
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derivedKeyBits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: 100000,
      hash: "SHA-256"
    },
    baseKey,
    256
  );
  return btoa(String.fromCharCode(...new Uint8Array(derivedKeyBits)));
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const pair of cookieHeader.split(";")) {
    const [key, ...val] = pair.trim().split("=");
    if (key) {
      cookies[key] = decodeURIComponent(val.join("="));
    }
  }
  return cookies;
}

// One conditional UPDATE claims the send, so parallel requests cannot both pass the cooldown.
// A failed send gives the claim back, so the user can retry at once. The same stamp limits the
// notice to a verified owner, so signup cannot be used to flood their inbox. Callers never see
// the cooldown: telling "cooldown" from "sent" would show which addresses have a profile.
async function claimAndSend(db: D1Database, userId: string, send: () => Promise<boolean>): Promise<"sent" | "failed" | "cooldown"> {
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const claimed = await db
    .prepare(
      "UPDATE profiles SET verification_sent_at = ? WHERE id = ? AND (verification_sent_at IS NULL OR verification_sent_at < ?)"
    )
    .bind(stamp, userId, new Date(now - RESEND_COOLDOWN_MS).toISOString())
    .run();
  if (!claimed.meta?.changes) return "cooldown";
  if (await send()) return "sent";
  await releaseClaim(db, userId, stamp);
  return "failed";
}

async function releaseClaim(db: D1Database, userId: string, stamp: string): Promise<void> {
  await db.prepare("UPDATE profiles SET verification_sent_at = NULL WHERE id = ? AND verification_sent_at = ?").bind(userId, stamp).run();
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // Checked before any route so signup cannot create a profile it then fails to sign in.
  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret) return misconfigured();

  if (!env.DB) {
    return new Response("Database binding 'DB' is missing. Please bind your D1 database to the Pages project.", { status: 500 });
  }

  // GET /api/auth/oauth/google
  if (path === "/api/auth/oauth/google" && request.method === "GET") {
    const googleClientId = env.GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      return new Response("Google OAuth is not configured (GOOGLE_CLIENT_ID missing)", { status: 500 });
    }
    const redirectUri = `${url.origin}/api/auth/oauth/callback`;
    const state = crypto.randomUUID();
    const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?response_type=code&client_id=${googleClientId}&redirect_uri=${encodeURIComponent(redirectUri)}&scope=openid%20profile%20email&state=${encodeURIComponent(state)}`;
    const isSecure = url.protocol === "https:";
    const headers = new Headers({
      Location: googleAuthUrl,
      "Set-Cookie": `oauth_state=${state}; HttpOnly; Path=/api/auth/oauth/callback; SameSite=Lax; Max-Age=600${isSecure ? "; Secure" : ""}`
    });
    return new Response(null, { status: 302, headers });
  }

  // GET /api/auth/oauth/callback
  if (path === "/api/auth/oauth/callback" && request.method === "GET") {
    const isSecure = url.protocol === "https:";
    const clearStateCookie = `oauth_state=; HttpOnly; Path=/api/auth/oauth/callback; SameSite=Lax; Max-Age=0${isSecure ? "; Secure" : ""}`;

    try {
      const stateParam = url.searchParams.get("state");
      const cookies = parseCookies(request.headers.get("Cookie"));
      const storedState = cookies["oauth_state"];

      if (!stateParam || !storedState || stateParam !== storedState) {
        return new Response("Invalid or missing OAuth state parameter", {
          status: 403,
          headers: { "Set-Cookie": clearStateCookie }
        });
      }

      const code = url.searchParams.get("code");
      if (!code) {
        return new Response("Missing authorization code", {
          status: 400,
          headers: { "Set-Cookie": clearStateCookie }
        });
      }

      const googleClientId = env.GOOGLE_CLIENT_ID;
      const googleClientSecret = env.GOOGLE_CLIENT_SECRET;
      if (!googleClientId || !googleClientSecret) {
        return new Response("Google OAuth is not configured (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET missing)", { status: 500 });
      }
      const redirectUri = `${url.origin}/api/auth/oauth/callback`;

      // Exchange code for token
      const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: googleClientId,
          client_secret: googleClientSecret,
          redirect_uri: redirectUri,
          grant_type: "authorization_code"
        })
      });

      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenRes.ok) {
        return new Response(JSON.stringify({ error: "Failed to exchange Google token", code: "google_token_exchange" }), {
          status: 400,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": clearStateCookie
          }
        });
      }

      const { access_token } = tokenJson;

      // Fetch user info from Google
      const userRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
        headers: { Authorization: `Bearer ${access_token}` }
      });

      const userJson = (await userRes.json()) as Omit<GoogleUserInfo, "email"> & { email?: string };
      if (!userRes.ok) {
        return new Response("Failed to fetch Google user profile", {
          status: 400,
          headers: { "Set-Cookie": clearStateCookie }
        });
      }

      const { email, name, picture } = userJson;
      if (!email) {
        return new Response("Email not provided by Google", {
          status: 400,
          headers: { "Set-Cookie": clearStateCookie }
        });
      }

      const linked = await resolveGoogleUser(env.DB, {
        sub: userJson.sub,
        email,
        email_verified: userJson.email_verified,
        name,
        picture
      });
      if ("error" in linked) {
        return new Response("Email Google belum terverifikasi. Verifikasi email di akun Google, lalu coba lagi.", {
          status: 400,
          headers: { "Set-Cookie": clearStateCookie }
        });
      }
      const { userId } = linked;

      // The email stays as Google sent it: the client derives its E2EE passphrase from
      // `${userId}:${session.user.email}`, so changing its case would lock existing notes.
      const token = await signToken({ sub: userId, email }, jwtSecret);

      const session = {
        access_token: token,
        token_type: "bearer",
        expires_in: 2592000,
        user: {
          id: userId,
          email,
          user_metadata: {
            display_name: name,
            avatar_url: picture
          }
        }
      };

      // Output script to store session in localStorage and redirect
      const html = `
        <!DOCTYPE html>
        <html>
        <head><title>Redirecting...</title></head>
        <body>
          <script>
            try {
              const session = ${jsonForScript(session)};
              localStorage.setItem('satset-session', JSON.stringify(session));
              const redirectTo = sessionStorage.getItem('oauth_redirect_to') || '/';
              sessionStorage.removeItem('oauth_redirect_to');
              window.location.href = redirectTo;
            } catch (e) {
              document.body.innerText = "Error completing authentication: " + e.message;
            }
          </script>
        </body>
        </html>
      `;

      return new Response(html, {
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Set-Cookie": clearStateCookie
        }
      });
    } catch (error: unknown) {
      return internalError("oauth callback", error, { "Set-Cookie": clearStateCookie });
    }
  }

  // POST /api/auth/signup
  if (path === "/api/auth/signup" && request.method === "POST") {
    try {
      const body = jsonObject(await request.json());
      const { password, display_name, phone_number, encryption_salt } = body;
      const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";

      if (!email || !password) {
        return new Response(JSON.stringify({ error: "Missing required fields" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
        return badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
      }

      if (await captchaRejected(env, request, body.captchaToken)) {
        return badRequest("Captcha verification failed");
      }

      // Checked before the insert so a missing key never leaves a profile nobody can verify.
      const resendKey = env.RESEND_API_KEY;
      if (!resendKey) return emailUnavailable();

      // Every outcome below answers with this same body, so a caller cannot tell a new address
      // from one that already has an account (CWE-204). email_sent is false only when Resend
      // failed, never because a cooldown held the mail back.
      const checkYourEmail = (emailSent: boolean) => jsonResponse(201, { verification_required: true, email, email_sent: emailSent });

      // Older rows may keep the case they were typed with. A verified row sorts first, so any
      // verified twin keeps its account.
      const existingUser = await env.DB.prepare(
        "SELECT id, email, email_verified FROM profiles WHERE lower(trim(email)) = ? ORDER BY email_verified DESC LIMIT 1"
      )
        .bind(email)
        .first<{ id: string; email: string; email_verified: number }>();

      // The owner gets a notice instead of a link and nothing changes. The hash is computed and
      // dropped so this branch costs what a new signup costs.
      const noticeOwner = async (profile: { id: string; email: string }) => {
        await hashPassword(password, profile.email);
        const outcome = await claimAndSend(env.DB, profile.id, () => sendAccountExists(resendKey, profile.email));
        return checkYourEmail(outcome !== "failed");
      };

      if (existingUser && existingUser.email_verified !== 0) return await noticeOwner(existingUser);

      if (existingUser) {
        // Nobody has proved they own this address yet, so whoever signed up first may be squatting
        // it. The newest signup replaces every field the earlier one supplied; only the inbox owner
        // can then verify. The email_verified guard keeps a profile verified meanwhile untouched.
        const takeover = await env.DB.prepare(
          "UPDATE profiles SET password_hash = ?, encryption_salt = ?, phone_number = ?, display_name = ?, updated_at = ? WHERE id = ? AND email_verified = 0"
        )
          .bind(
            await hashPassword(password, existingUser.email),
            encryption_salt || null,
            phone_number || null,
            display_name || null,
            new Date().toISOString(),
            existingUser.id
          )
          .run();
        // Verified between the read and this write: the profile now belongs to its owner.
        if (!takeover.meta?.changes) return await noticeOwner(existingUser);
        const outcome = await claimAndSend(env.DB, existingUser.id, () =>
          sendVerification(resendKey, jwtSecret, existingUser.id, existingUser.email)
        );
        return checkYourEmail(outcome !== "failed");
      }

      const userId = crypto.randomUUID();
      const passHash = await hashPassword(password, email); // salt with email
      const now = new Date().toISOString();
      const { role, forum_role, blog_role } = DEFAULT_PROFILE_ROLES;

      // Unverified until the emailed link is confirmed: no session is issued here, so nobody can
      // use an account made with someone else's address.
      await env.DB.prepare(
        `INSERT INTO profiles (id, email, password_hash, display_name, phone_number, encryption_salt, role, forum_role, blog_role, created_at, updated_at, email_verified, verification_sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
        .bind(
          userId,
          email,
          passHash,
          display_name || null,
          phone_number || null,
          encryption_salt || null,
          role,
          forum_role,
          blog_role,
          now,
          now,
          now
        )
        .run();

      // The insert stamped the send; a failed send gives it back as claimAndSend does, so a retry
      // answers like a retry on any other address.
      const emailSent = await sendVerification(resendKey, jwtSecret, userId, email);
      if (!emailSent) await releaseClaim(env.DB, userId, now);
      return checkYourEmail(emailSent);
    } catch (error: unknown) {
      return internalError("signup", error);
    }
  }

  // POST /api/auth/login
  if (path === "/api/auth/login" && request.method === "POST") {
    try {
      const body = jsonObject(await request.json());
      const { password } = body;
      const typed = typeof body.email === "string" ? body.email.trim() : "";

      if (!typed || !password) {
        return new Response(JSON.stringify({ error: "Missing email or password" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      if (await captchaRejected(env, request, body.captchaToken)) {
        return badRequest("Captcha verification failed");
      }

      // Rows with a password go first, so a Google-only twin that differs only in case cannot
      // shadow the password profile; among those, an exact match keeps legacy rows reachable.
      const user = await env.DB.prepare(
        "SELECT id, email, password_hash, display_name, encryption_salt, email_verified FROM profiles WHERE lower(trim(email)) = ? ORDER BY (coalesce(password_hash, '') <> '') DESC, (email = ?) DESC LIMIT 1"
      )
        .bind(normalizeEmail(typed), typed)
        .first<{ id: string; email: string; password_hash: string | null; display_name: string | null; encryption_salt: string | null; email_verified: number }>();

      // An unknown email still pays for one hash, so the response time does not tell which
      // emails have an account. The salt is the email as it was stored at signup, which older
      // rows kept in mixed case.
      const inputHash = await hashPassword(String(password), user ? user.email : typed);
      // An unverified profile gets the wrong-password answer too: signup with password P creates
      // one for an unknown email, so a distinct answer to a login with P would tell which
      // addresses already had an account. The login form offers the verification link instead.
      if (
        !user ||
        !sameHash(inputHash, typeof user.password_hash === "string" ? user.password_hash : "") ||
        user.email_verified === 0
      ) {
        return badRequest("Invalid credentials");
      }

      const token = await signToken({ sub: user.id, email: user.email }, jwtSecret);

      const session = {
        access_token: token,
        token_type: "bearer",
        expires_in: 2592000,
        user: {
          id: user.id,
          email: user.email,
          user_metadata: {
            display_name: user.display_name,
          }
        }
      };

      return new Response(JSON.stringify({ session }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError("login", error);
    }
  }

  // POST only: mail scanners open links with GET, and that must not verify anything.
  if (path === "/api/auth/verify-email" && request.method === "POST") {
    try {
      const body = jsonObject(await request.json());
      const claims = await readVerificationToken(body.token, jwtSecret);
      const invalid = () => jsonResponse(400, { error: "Invalid or expired link", code: "invalid_token" });
      if (!claims) return invalid();
      const profile = await env.DB.prepare(
        "SELECT email, password_hash FROM profiles WHERE id = ? AND lower(trim(email)) = ?"
      )
        .bind(claims.sub, normalizeEmail(claims.email))
        .first<{ email: string; password_hash: string | null }>();
      if (!profile) return invalid();

      // A later signup may have replaced the credentials since this link was mailed, so the link
      // only verifies the password the profile holds now, typed by the person who opened it.
      const wrongPassword = () => jsonResponse(400, { error: "Wrong password", code: "wrong_password" });
      const storedHash = profile.password_hash ?? "";
      const typedHash = await hashPassword(typeof body.password === "string" ? body.password : "", profile.email);
      if (typeof body.password !== "string" || !body.password || !storedHash || !sameHash(typedHash, storedHash)) {
        return wrongPassword();
      }
      // The hash is checked again in the WHERE, so a takeover between the read and this write loses.
      const result = await env.DB.prepare(
        "UPDATE profiles SET email_verified = 1, updated_at = ? WHERE id = ? AND lower(trim(email)) = ? AND password_hash = ?"
      )
        .bind(new Date().toISOString(), claims.sub, normalizeEmail(claims.email), storedHash)
        .run();
      if (!result.meta?.changes) return wrongPassword();
      return jsonResponse(200, { verified: true });
    } catch (error: unknown) {
      return internalError("verify-email", error);
    }
  }

  // Every email gets the same 200: unknown, already verified, sent, or held back by the cooldown.
  // A 429 inside the cooldown would show that the signup just before it created a profile, which
  // it does for a new address and not for one that already has an account (CWE-204). For the same
  // reason the lookup and the send run after the answer, in waitUntil: only a pending profile
  // waits for Resend, so an answer that waited for it would take longer for exactly those. The
  // work is one query, one token and one Resend call: waitUntil shares the request's CPU budget and
  // is cut at 30 s, and this fits both. Without waitUntil (tests) it is awaited before answering.
  if (path === "/api/auth/resend-verification" && request.method === "POST") {
    try {
      const body = jsonObject(await request.json());
      const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
      if (!email) return badRequest("Missing email");
      if (await captchaRejected(env, request, body.captchaToken)) {
        return badRequest("Captcha verification failed");
      }
      const resendKey = env.RESEND_API_KEY;
      if (!resendKey) return emailUnavailable();

      const resendIfPending = async () => {
        const profile = await env.DB.prepare(
          "SELECT id, email FROM profiles WHERE lower(trim(email)) = ? AND email_verified = 0 AND coalesce(password_hash, '') <> '' LIMIT 1"
        )
          .bind(email)
          .first<{ id: string; email: string }>();
        if (!profile) return;
        await claimAndSend(env.DB, profile.id, () => sendVerification(resendKey, jwtSecret, profile.id, profile.email));
      };
      // Logged by error name only, as internalError does: the answer has already gone out.
      const work = resendIfPending().catch((error: unknown) => {
        console.log("[api/auth] resend-verification failed:", error instanceof Error ? error.name : typeof error);
      });
      if (typeof context.waitUntil === "function") context.waitUntil(work);
      else await work;
      return jsonResponse(200, { ok: true });
    } catch (error: unknown) {
      return internalError("resend-verification", error);
    }
  }

  // POST /api/auth/logout: ends every session of the caller, on every device.
  if (path === "/api/auth/logout" && request.method === "POST") {
    try {
      const user = await getUser(request, env);
      if (!user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
      await revokeTokens(env.DB, user.id);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError("logout", error);
    }
  }

  return new Response("Not Found", { status: 404 });
};
