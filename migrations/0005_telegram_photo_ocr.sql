-- Telegram photo OCR consent and webhook update dedupe.
-- photo_ocr_consent: 1 once the user allows photos sent to the bot to go to the AI provider
-- (one setting per account); only the user can set it, through /api/db.
ALTER TABLE telegram_integrations ADD COLUMN photo_ocr_consent INTEGER NOT NULL DEFAULT 0;

-- One row per Telegram update_id, written before the update is processed, so a delivery
-- Telegram retries is skipped. The webhook deletes rows older than 7 days.
CREATE TABLE telegram_updates (
    update_id INTEGER PRIMARY KEY,
    received_at TEXT NOT NULL
);
