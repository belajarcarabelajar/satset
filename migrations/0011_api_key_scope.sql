ALTER TABLE api_keys ADD COLUMN scope TEXT NOT NULL DEFAULT 'inbox' CHECK (scope IN ('inbox', 'notes:read'));
-- What one API key may do, set when the key is created and never changed: inbox writes sealed
-- notes to POST /api/agent/inbox; notes:read reads the owner's note ciphertext and passphrase-
-- wrapped data key through /api/sync. Existing keys become inbox, the only kind there was.
-- The file starts with a statement, not a comment, so it also runs when comment lines are
-- stripped and the SQL is passed as one --command value.
