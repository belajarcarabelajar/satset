import type { DbPort } from "../db/port";

// Production profiles.role and profiles.forum_role are NOT NULL without a default; these
// values match every existing regular user. Never take them from the request.
export const DEFAULT_PROFILE_ROLES = { role: "user", forum_role: "member", blog_role: "reader" } as const;

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified: boolean | string;
  name?: string;
  picture?: string;
}

export type GoogleLinkResult = { userId: string } | { error: "email_unverified" };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// D1 and bun:sqlite both word it this way; migration 0010 raises it when another request
// stored the same address first.
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes("UNIQUE constraint failed");
}

interface LinkCandidate {
  id: string;
  has_password: number;
  email_verified: number;
}

// Linking by email is only safe when Google vouches that the user owns that address,
// so an unverified email is refused even when no profile uses it yet.
export async function resolveGoogleUser(db: DbPort, info: GoogleUserInfo): Promise<GoogleLinkResult> {
  if (info.email_verified !== true && info.email_verified !== "true") {
    return { error: "email_unverified" };
  }

  const email = normalizeEmail(info.email);
  // A profile that also has a password is linked too, and its password keeps working (owner
  // decision 2026-11-10): people who used Google before the security update must not be locked
  // out, and there is no password reset. Passwordless rows sort first so a legacy case-variant
  // duplicate made by Google sign-in still wins; an empty password_hash counts as passwordless.
  const findExisting = () =>
    db
      .prepare(
        "SELECT id, coalesce(password_hash, '') <> '' AS has_password, email_verified FROM profiles WHERE lower(trim(email)) = ? ORDER BY has_password LIMIT 1",
      )
      .bind(email)
      .first<LinkCandidate>();
  const existing = await findExisting();
  if (existing) return await linkExisting(db, info, email, existing);

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const { role, forum_role, blog_role } = DEFAULT_PROFILE_ROLES;
  try {
    await db
      .prepare(
        `INSERT INTO profiles (id, email, display_name, avatar_url, role, forum_role, blog_role, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(userId, email, info.name || null, info.picture || null, role, forum_role, blog_role, now, now)
      .run();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await findExisting();
    if (!winner) throw error;
    return await linkExisting(db, info, email, winner);
  }
  return { userId };
}

async function linkExisting(db: DbPort, info: GoogleUserInfo, email: string, existing: LinkCandidate): Promise<GoogleLinkResult> {
  if (existing.has_password && existing.email_verified === 0) {
    // Nobody proved they own this address when the password was set, so it may be an attacker
    // who signed up with the victim's email. Google proves ownership: the profile becomes a
    // plain Google profile, and the password and every field the signup supplied are dropped.
    // `email` is this row's own address after normalising (the lookup matched lower(trim(email))),
    // so the unique index on that expression cannot reject the UPDATE.
    await db
      .prepare(
        "UPDATE profiles SET password_hash = NULL, encryption_salt = NULL, phone_number = NULL, display_name = ?, avatar_url = ?, email = ?, email_verified = 1, verification_sent_at = NULL, updated_at = ? WHERE id = ?",
      )
      .bind(info.name || null, info.picture || null, email, new Date().toISOString(), existing.id)
      .run();
    return { userId: existing.id };
  }
  return { userId: existing.id };
}
