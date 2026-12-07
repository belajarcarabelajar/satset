CREATE UNIQUE INDEX idx_profiles_email_unique ON profiles(lower(trim(email)));
-- One profile per address, whatever its letter case or surrounding spaces (satset#81). Signup,
-- Google sign-in and confirm-email-change each check the address before they write, but two
-- requests can pass that check together; the index makes the second write fail, and each writer
-- answers that failure as if its check had seen the other row.
-- Production check 2026-12-07 (cf d1 query, aggregate only): 0 duplicate groups on
-- lower(trim(email)), so the index builds on the live data.
-- Every lookup by address uses lower(trim(email)), so this index also serves those lookups.
-- The file starts with a statement, not a comment, so it also runs when comment lines are
-- stripped and the SQL is passed as one --command value.
