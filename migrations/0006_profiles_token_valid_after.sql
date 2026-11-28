-- Server-side logout. A session token whose iat (epoch seconds) is below this value is
-- rejected by getUser (server/auth/jwt.ts); POST /api/auth/logout sets it to the current time.
-- 0 means no logout yet, so every token issued before this migration stays valid.
ALTER TABLE profiles ADD COLUMN token_valid_after INTEGER NOT NULL DEFAULT 0;
