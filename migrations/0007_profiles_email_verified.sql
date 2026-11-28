-- Email verification for password signups (owner decision 2026-11-11).
-- Every profile that exists when this runs counts as verified (DEFAULT 1), so current users
-- are not locked out; only the signup route inserts 0. verification_sent_at drives the
-- resend cooldown.
ALTER TABLE profiles ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1;
ALTER TABLE profiles ADD COLUMN verification_sent_at TEXT;
