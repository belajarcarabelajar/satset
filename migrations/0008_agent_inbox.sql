ALTER TABLE user_keys ADD COLUMN inbox_public_key TEXT;
-- Agent inbox: notes an agent seals to the user's inbox public key, imported by the web app
-- after unlock. Additive only. The file starts with a statement, not a comment, so it also
-- runs when comment lines are stripped and the SQL is passed as one --sql= value.
-- user_keys: the inbox keypair. The public key is the raw P-256 point (base64url); the
-- private key is AES-GCM encrypted with the data key, so the server never reads it.
ALTER TABLE user_keys ADD COLUMN inbox_private_key_enc TEXT;
ALTER TABLE user_keys ADD COLUMN inbox_key_id TEXT;
ALTER TABLE user_keys ADD COLUMN inbox_key_created_at TEXT;

-- Sealed notes, written only by POST /api/agent/inbox; the owner selects, counts and deletes.
CREATE TABLE agent_inbox (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    api_key_id TEXT NOT NULL,
    inbox_key_id TEXT NOT NULL,
    envelope TEXT NOT NULL,
    byte_size INTEGER NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX idx_agent_inbox_user_created ON agent_inbox(user_id, created_at);

-- Per-key fixed-window write counter, one row per key, server-only.
CREATE TABLE api_key_rate (
    api_key_id TEXT PRIMARY KEY NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
);

-- The inbox endpoint looks keys up by token hash; without this index the lookup scans api_keys.
CREATE INDEX idx_api_keys_token_hash ON api_keys(token_hash);

-- getPlanTier filters on user_id and sorts by created_at DESC: (user_id, created_at) removes the
-- scan and the temp B-tree, and status and plan_tier make the index covering.
CREATE INDEX idx_subscriptions_user_created ON subscriptions(user_id, created_at, status, plan_tier);
