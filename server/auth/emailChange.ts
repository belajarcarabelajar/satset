import type { DbPort } from "../db/port";
import { emailChangeEmail, emailChangedNotice, sendEmail } from "../email/resend";
import { LEGACY_CIPHERTEXT_SQL } from "../policy/e2ee";
import { isUniqueViolation, normalizeEmail } from "./googleLink";
import { errorName, invalidToken, jsonObject, jsonResponse } from "./http";
import { revokeTokens } from "./jwt";
import { createLinkToken, readLinkToken } from "./linkToken";
import { claimSend, releaseClaim } from "./mailClaim";
import { hashPassword, sameHash } from "./password";
import { AUTH_LIMITS, hitAuthRate, rateLimited } from "./rateLimit";

// Same rule and length cap as invite-user in functions/api/functions/[[path]].ts.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL_LENGTH = 255;

export interface AccountEnv {
  DB: DbPort;
  JWT_SECRET?: string;
  RESEND_API_KEY?: string;
}

export const wrongPassword = (): Response => jsonResponse(400, { error: "Wrong password", code: "wrong_password" });

interface PasswordProfile {
  id: string;
  email: string;
  password_hash: string;
}

const binding = (email: string, passwordHash: string) => `${email}.${passwordHash}`;

const emailTaken = () => jsonResponse(409, { error: "That email already has an account", code: "email_taken" });

const legacyNotes = () =>
  jsonResponse(409, { error: "Notes still use the old encryption; finish re-encrypting them first", code: "legacy_notes" });

async function hasLegacyNotes(db: DbPort, userId: string): Promise<boolean> {
  const row = await db.prepare(`SELECT COUNT(*) AS cnt ${LEGACY_CIPHERTEXT_SQL}`).bind(userId).first<{ cnt: number }>();
  return Number(row?.cnt ?? 0) > 0;
}

async function addressTaken(db: DbPort, email: string, userId: string): Promise<boolean> {
  const row = await db.prepare("SELECT 1 AS hit FROM profiles WHERE lower(trim(email)) = ? AND id <> ? LIMIT 1").bind(email, userId).first();
  return row !== null;
}

// A Resend failure is reported as false, never thrown, so the cooldown claim is given back.
async function sendChangeLink(apiKey: string, secret: string, profile: PasswordProfile, newEmail: string): Promise<boolean> {
  try {
    const token = await createLinkToken("email-change", { sub: profile.id, email: newEmail }, binding(profile.email, profile.password_hash), secret);
    await sendEmail(apiKey, emailChangeEmail(newEmail, token));
    return true;
  } catch (error) {
    console.log("[api/auth] email change link failed:", errorName(error));
    return false;
  }
}

/**
 * The email half of update-user, after the current password was checked. A taken address gets the
 * same answer as a free one and no mail, so the route does not tell which addresses have an account.
 * The mail goes out after the response (waitUntil), so the answer time does not tell them apart either.
 */
export async function requestEmailChange(
  env: AccountEnv,
  profile: PasswordProfile,
  rawEmail: string,
  jwtSecret: string,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const newEmail = normalizeEmail(rawEmail);
  if (newEmail.length > MAX_EMAIL_LENGTH || !EMAIL_PATTERN.test(newEmail)) {
    return jsonResponse(400, { error: "Invalid email address", code: "invalid_email" });
  }
  if (newEmail === normalizeEmail(profile.email)) {
    return jsonResponse(400, { error: "This is already your email", code: "same_email" });
  }
  // Legacy notes open only with a keyring derived from the current email, so a change would lock them.
  if (await hasLegacyNotes(env.DB, profile.id)) return legacyNotes();
  const resendKey = env.RESEND_API_KEY;
  if (!resendKey) return jsonResponse(503, { error: "Email is not available right now", code: "email_unavailable" });

  const send = (await addressTaken(env.DB, newEmail, profile.id))
    ? async () => true
    : () => sendChangeLink(resendKey, jwtSecret, profile, newEmail);
  const stamp = await claimSend(env.DB, profile.id);
  if (!stamp) return jsonResponse(429, { error: "Please wait a minute before asking again", code: "cooldown" });
  // A failed send gives the claim back, so the user can retry at once.
  const work = send()
    .then(async (sent) => {
      if (!sent) await releaseClaim(env.DB, profile.id, stamp);
    })
    .catch((error: unknown) => {
    console.log("[api/auth] email change send failed:", errorName(error));
  });
  if (waitUntil) waitUntil(work);
  else await work;
  return jsonResponse(200, { email_change_pending: true });
}

/** POST /api/auth/confirm-email-change: `{ token, password }` from the ec1 link mailed to the new address. */
export async function handleConfirmEmailChange(request: Request, env: AccountEnv, jwtSecret: string): Promise<Response> {
  const db = env.DB;
  const body = jsonObject(await request.json());
  // Held from the binding lookup, so the password is checked against the very row the MAC covered.
  const bound: { row?: PasswordProfile } = {};
  const claims = await readLinkToken(
    "email-change",
    body.token,
    async (sub) => {
      const row = await db.prepare("SELECT id, email, password_hash FROM profiles WHERE id = ?").bind(sub).first<{
        id: string;
        email: string;
        password_hash: string | null;
      }>();
      if (!row || !row.password_hash) return null;
      bound.row = { id: row.id, email: row.email, password_hash: row.password_hash };
      return binding(row.email, row.password_hash);
    },
    jwtSecret,
  );
  const profile = bound.row;
  if (!claims || typeof claims.email !== "string" || !profile) return invalidToken();

  const rate = await hitAuthRate(db, [{ scope: "account:confirm", value: profile.id, limit: AUTH_LIMITS.account }], Date.now());
  if (rate.limited) return rateLimited(rate.retryAfter);
  const password = typeof body.password === "string" ? body.password : "";
  const typedHash = await hashPassword(password, profile.email);
  if (!password || !sameHash(typedHash, profile.password_hash)) return wrongPassword();

  const newEmail = normalizeEmail(claims.email);
  // The password hash is salted with the email, so it is rewritten with the new address as salt.
  const newHash = await hashPassword(password, newEmail);
  // One statement, so no other profile can take the address and no legacy note can appear between check and write.
  let result: { meta: { changes: number } };
  try {
    result = await db
      .prepare(
        `UPDATE profiles SET email = ?, password_hash = ?, email_verified = 1, updated_at = ? WHERE id = ? AND email = ? AND password_hash = ? AND NOT EXISTS (SELECT 1 FROM profiles p2 WHERE lower(trim(p2.email)) = ? AND p2.id <> ?) AND NOT EXISTS (SELECT 1 ${LEGACY_CIPHERTEXT_SQL})`,
      )
      .bind(newEmail, newHash, new Date().toISOString(), profile.id, profile.email, profile.password_hash, newEmail, profile.id, profile.id)
      .run();
  } catch (error) {
    // Migration 0010's index refused the address: another profile stored it concurrently.
    if (isUniqueViolation(error)) return emailTaken();
    throw error;
  }
  if (!result.meta?.changes) {
    if (await addressTaken(db, newEmail, profile.id)) return emailTaken();
    if (await hasLegacyNotes(db, profile.id)) return legacyNotes();
    return invalidToken();
  }

  await revokeTokens(db, profile.id, Date.now());
  const resendKey = env.RESEND_API_KEY;
  if (resendKey) {
    try {
      await sendEmail(resendKey, emailChangedNotice(profile.email, newEmail));
    } catch (error) {
      console.log("[api/auth] email changed notice failed:", errorName(error));
    }
  }
  return jsonResponse(200, { changed: true });
}
