CREATE TABLE auth_rate (
    bucket TEXT PRIMARY KEY NOT NULL,
    window_start INTEGER NOT NULL,
    count INTEGER NOT NULL
);
CREATE INDEX idx_auth_rate_window ON auth_rate(window_start);
-- Fixed-window attempt counters for login, signup and account changes (server/auth/rateLimit.ts).
-- The file starts with a statement, not a comment, so it also runs when comment lines are
-- stripped and the SQL is passed as one --sql= value. Additive only.
-- bucket is the hex SHA-256 of "<scope>:<value>", so the table never holds an email or an IP.
-- The window_start index serves the prune that deletes rows of older windows.
