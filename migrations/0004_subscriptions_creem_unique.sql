-- One subscriptions row per Creem subscription. The Creem webhook updates by this column and
-- inserts only when no row has it; this index makes a concurrent duplicate insert fail (the
-- webhook then answers 500 and Creem's retry takes the update path). SQLite treats NULLs as
-- distinct, so rows without a Creem id are still allowed.
-- Production on 2026-11-10: 4 rows, 3 distinct non-NULL ids and 1 NULL.
-- Revert: DROP INDEX IF EXISTS idx_subscriptions_creem_subscription_id;
CREATE UNIQUE INDEX IF NOT EXISTS idx_subscriptions_creem_subscription_id
  ON subscriptions(creem_subscription_id);
