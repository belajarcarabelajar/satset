-- One wrapped data key (DEK) per user for v3 note encryption.
-- migrated_at is written only by the e2ee_complete_migration RPC; once set,
-- the server refuses note titles and contents that are not v3.
CREATE TABLE user_keys (
    user_id TEXT PRIMARY KEY NOT NULL,
    wrapped_dek_pass TEXT NOT NULL,
    pass_salt TEXT NOT NULL,
    kdf TEXT NOT NULL,
    kdf_iterations INTEGER NOT NULL,
    wrapped_dek_recovery TEXT NOT NULL,
    key_id TEXT NOT NULL,
    migrated_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
