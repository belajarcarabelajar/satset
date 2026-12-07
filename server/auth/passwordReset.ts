import { passwordResetEmail, sendEmail } from "../email/resend";
import { captchaRejected } from "./captcha";
import type { AccountEnv } from "./emailChange";
import { normalizeEmail } from "./googleLink";
import { badRequest, jsonObject, jsonResponse } from "./http";
import { getUser, revokeTokens } from "./jwt";
import { createLinkToken, readLinkToken } from "./linkToken";
import { claimAndSend } from "./mailClaim";
import { MIN_PASSWORD_LENGTH, hashPassword } from "./password";

export interface PasswordResetEnv extends AccountEnv {
  TURNSTILE_SECRET_KEY?: string;
}

interface ResetProfile {
  id: string;
  email: string;
  password_hash: string;
}

const ELIGIBLE = "email_verified = 1 AND coalesce(password_hash, '') <> '' LIMIT 1";

const invalidToken = () => jsonResponse(400, { error: "Invalid or expired link", code: "invalid_token" });

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

// A Resend failure is reported as false, never thrown, so the cooldown claim is given back.
async function sendResetLink(apiKey: string, secret: string, profile: ResetProfile): Promise<boolean> {
  try {
    const token = await createLinkToken("password-reset", { sub: profile.id }, profile.password_hash, secret);
    await sendEmail(apiKey, passwordResetEmail(profile.email, token));
    return true;
  } catch (error) {
    console.log("[api/auth] password reset link failed:", errorName(error));
    return false;
  }
}

/**
 * POST /api/auth/request-password-reset: `{ email, captchaToken }`, or a Bearer for the caller's own
 * address. Every case answers the same 200 and the lookup runs after the answer, as resend-verification
 * does, so neither the body nor the timing tells which addresses have a resettable account.
 */
export async function handleRequestPasswordReset(
  request: Request,
  env: PasswordResetEnv,
  jwtSecret: string,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const user = await getUser(request, env);
  let lookup: { where: string; value: string };
  if (user) {
    lookup = { where: "id = ?", value: user.id };
  } else {
    const body = jsonObject(await request.json());
    const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
    if (!email) return badRequest("Missing email");
    if (await captchaRejected(env.TURNSTILE_SECRET_KEY, request, body.captchaToken)) {
      return badRequest("Captcha verification failed");
    }
    lookup = { where: "lower(trim(email)) = ?", value: email };
  }
  const resendKey = env.RESEND_API_KEY;
  if (!resendKey) return jsonResponse(503, { error: "Email is not available right now", code: "email_unavailable" });

  const sendIfEligible = async () => {
    const profile = await env.DB.prepare(`SELECT id, email, password_hash FROM profiles WHERE ${lookup.where} AND ${ELIGIBLE}`)
      .bind(lookup.value)
      .first<ResetProfile>();
    if (!profile) return;
    await claimAndSend(env.DB, profile.id, () => sendResetLink(resendKey, jwtSecret, profile));
  };
  const work = sendIfEligible().catch((error: unknown) => {
    console.log("[api/auth] request-password-reset failed:", errorName(error));
  });
  if (waitUntil) waitUntil(work);
  else await work;
  return jsonResponse(200, { ok: true });
}

/** POST /api/auth/reset-password: `{ token, password }` from the pr1 link. */
export async function handleResetPassword(request: Request, env: PasswordResetEnv, jwtSecret: string): Promise<Response> {
  const db = env.DB;
  const body = jsonObject(await request.json());
  // Held from the binding lookup, so the UPDATE is conditioned on the very hash the MAC covered.
  const bound: { row?: ResetProfile } = {};
  const claims = await readLinkToken(
    "password-reset",
    body.token,
    async (sub) => {
      const row = await db.prepare("SELECT id, email, password_hash FROM profiles WHERE id = ?").bind(sub).first<{
        id: string;
        email: string;
        password_hash: string | null;
      }>();
      if (!row || !row.password_hash) return null;
      bound.row = { id: row.id, email: row.email, password_hash: row.password_hash };
      return row.password_hash;
    },
    jwtSecret,
  );
  const profile = bound.row;
  if (!claims || !profile) return invalidToken();

  const password = typeof body.password === "string" ? body.password : "";
  if (password.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(400, { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`, code: "weak_password" });
  }
  // The bound hash in the WHERE makes the link single-use: once the hash changes the MAC no longer matches either.
  const result = await db
    .prepare("UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ? AND password_hash = ?")
    .bind(await hashPassword(password, profile.email), new Date().toISOString(), profile.id, profile.password_hash)
    .run();
  if (!result.meta?.changes) return invalidToken();

  await revokeTokens(db, profile.id, Date.now());
  return jsonResponse(200, { reset: true });
}
