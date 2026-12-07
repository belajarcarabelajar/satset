import { requestEmailChange, wrongPassword, type AccountEnv } from "./emailChange";
import { jsonObject, jsonResponse } from "./http";
import { getUser, revokeTokens, signToken } from "./jwt";
import { MIN_PASSWORD_LENGTH, hashPassword, sameHash } from "./password";
import { AUTH_LIMITS, hitAuthRate, rateLimited } from "./rateLimit";

interface AccountProfile {
  id: string;
  email: string;
  password_hash: string | null;
  display_name: string | null;
}

/** POST /api/auth/update-user: `{ password, currentPassword }` or `{ email, currentPassword }` for the Bearer's own profile. */
export async function handleUpdateUser(
  request: Request,
  env: AccountEnv,
  jwtSecret: string,
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<Response> {
  const user = await getUser(request, env);
  const unauthorized = () => jsonResponse(401, { error: "Unauthorized" });
  if (!user) return unauthorized();
  const profile = await env.DB.prepare("SELECT id, email, password_hash, display_name FROM profiles WHERE id = ?")
    .bind(user.id)
    .first<AccountProfile>();
  if (!profile) return unauthorized();

  const body = jsonObject(await request.json());
  const wantsPassword = typeof body.password === "string";
  const wantsEmail = typeof body.email === "string";
  if (wantsPassword === wantsEmail) return jsonResponse(400, { error: "Send either password or email" });

  const storedHash = profile.password_hash ?? "";
  if (!storedHash) return jsonResponse(400, { error: "This account has no password", code: "no_password" });
  const rate = await hitAuthRate(env.DB, [{ scope: "account:update", value: profile.id, limit: AUTH_LIMITS.account }], Date.now());
  if (rate.limited) return rateLimited(rate.retryAfter);
  const current = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const typedHash = await hashPassword(current, profile.email);
  if (!current || !sameHash(typedHash, storedHash)) return wrongPassword();

  if (wantsEmail) {
    return await requestEmailChange(env, { id: profile.id, email: profile.email, password_hash: storedHash }, body.email as string, jwtSecret, waitUntil);
  }

  const password = body.password as string;
  if (password.length < MIN_PASSWORD_LENGTH) {
    return jsonResponse(400, { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters`, code: "weak_password" });
  }
  // The old hash in the WHERE makes a concurrent change of the same password lose instead of both winning.
  const result = await env.DB.prepare("UPDATE profiles SET password_hash = ?, updated_at = ? WHERE id = ? AND password_hash = ?")
    .bind(await hashPassword(password, profile.email), new Date().toISOString(), profile.id, storedHash)
    .run();
  if (!result.meta?.changes) return wrongPassword();

  // One clock for both: getUser rejects only iat < token_valid_after, so the new token survives the revoke.
  const now = Date.now();
  await revokeTokens(env.DB, profile.id, now);
  const token = await signToken({ sub: profile.id, email: profile.email }, jwtSecret, now);
  const session = {
    access_token: token,
    token_type: "bearer",
    expires_in: 2592000,
    user: { id: profile.id, email: profile.email, user_metadata: { display_name: profile.display_name } },
  };
  return jsonResponse(200, { session });
}
