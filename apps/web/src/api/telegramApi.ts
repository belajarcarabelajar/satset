import { supabase } from "./client";
import { encryptV3 } from "@/lib/e2ee/keys";

// /api/db answers a UNIQUE conflict with 409 "Record already exists"; the client shim
// keeps only the message, not the status.
const isDuplicateNoteError = (message: string): boolean =>
    /already exists|UNIQUE constraint failed/i.test(message);

/**
 * The note id is derived from the inbox row id, so an import retried after
 * "saved, but the inbox delete failed" conflicts with the first note instead of
 * adding a second one. Formatted as a UUID (version 8, RFC 9562 variant).
 */
export const telegramNoteId = async (inboxItemId: string): Promise<string> => {
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`satset-telegram-inbox:${inboxItemId}`)
    );
    const bytes = new Uint8Array(digest).slice(0, 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x80;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** The unlocked data key; both values are required to import. */
export interface TelegramImportKeys {
    dek: CryptoKey | null;
    keyId: string | null;
}

/** A parsed inbox message ready to become a note. */
export interface TelegramImportNote {
    userId: string;
    inboxItemId: string;
    rawTitle: string;
    rawContent: string;
    labels: string[];
}

export const TELEGRAM_IMPORT_LOCKED_MESSAGE =
    "Kunci enkripsi belum terbuka. Pesan tetap di inbox Telegram sampai catatan bisa dienkripsi.";

/** A message captured via Telegram bot, pending import into notes. */
export interface TelegramInboxItem {
    id: string;
    user_id: string;
    chat_id: number;
    message_text: string;
    telegram_message_id: number | null;
    processed: boolean;
    created_at: string;
}

/** A user's Telegram bot pairing/connection record. */
export interface TelegramIntegration {
    id: string;
    user_id: string;
    chat_id: number | null;
    pairing_code: string | null;
    paired: boolean;
    bot_token_hint: string | null;
    created_at: string;
    /** 1 when photos sent to the bot may go to the AI provider for OCR. */
    photo_ocr_consent?: number | boolean;
}

export const telegramApi = {
    async getTelegramInbox(userId: string) {
        return await supabase
            .from("telegram_inbox")
            .select("*")
            .eq("user_id", userId)
            .eq("processed", false)
            .order("created_at", { ascending: true });
    },

    async deleteTelegramInboxItem(id: string, userId: string) {
        return await supabase
            .from("telegram_inbox")
            .delete()
            .eq("id", id)
            .eq("user_id", userId);
    },

    /**
     * Saves one inbox message as a v3 note and deletes the inbox row only after the
     * save succeeded. Without a DEK, or when the save fails, the row stays for a retry.
     * A conflict on the derived note id means an earlier attempt already saved it.
     */
    async importTelegramNote(
        note: TelegramImportNote,
        keys: TelegramImportKeys
    ): Promise<{ noteId: string | null; error: Error | null }> {
        const { dek, keyId } = keys;
        if (!dek || !keyId) {
            return { noteId: null, error: new Error(TELEGRAM_IMPORT_LOCKED_MESSAGE) };
        }

        try {
            const noteId = await telegramNoteId(note.inboxItemId);
            const [title, content] = await Promise.all([
                encryptV3(note.rawTitle, dek, keyId),
                encryptV3(note.rawContent, dek, keyId),
            ]);

            // Plain insert, not upsert: upsert is INSERT OR REPLACE on the server and
            // would overwrite a note the user already edited after the first import.
            const { error: saveError } = await supabase.from("notes").insert({
                id: noteId,
                user_id: note.userId,
                title,
                content,
                timestamp: Date.now(),
                pinned: false,
                labels: note.labels,
                archived: false,
                encrypted: true,
                encryption_version: "v3",
            });
            if (saveError && !isDuplicateNoteError(saveError.message)) {
                return { noteId: null, error: new Error(saveError.message) };
            }

            const { error: deleteError } = await telegramApi.deleteTelegramInboxItem(note.inboxItemId, note.userId);
            return { noteId, error: deleteError ? new Error(deleteError.message) : null };
        } catch (error: unknown) {
            return { noteId: null, error: error instanceof Error ? error : new Error(String(error)) };
        }
    },

    // Deletes only the ids the user saw, so a message that arrives after the list
    // was shown survives "delete all".
    async deleteAllTelegramInboxItems(userId: string, ids: string[]) {
        if (ids.length === 0) return { data: null, error: null };
        return await supabase
            .from("telegram_inbox")
            .delete()
            .in("id", ids)
            .eq("user_id", userId)
            .eq("processed", false);
    },

    async getTelegramIntegration(userId: string) {
        return await supabase
            .from("telegram_integrations")
            .select("*")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();
    },

    /**
     * Asks the server for a fresh pairing code. The server deletes the caller's unpaired rows
     * and inserts a new one; clients cannot write telegram_integrations codes or pairing.
     */
    async requestPairingCode(): Promise<{ data: { pairing_code: string } | null; error: Error | null }> {
        const { data, error } = await supabase.functions.invoke("telegram-pairing-code", { body: {} });
        if (error) return { data: null, error: error instanceof Error ? error : new Error(String(error)) };
        const code = (data as { pairing_code?: unknown } | null)?.pairing_code;
        return typeof code === "string" ? { data: { pairing_code: code }, error: null } : { data: null, error: new Error("No pairing code") };
    },

    /** Turns Telegram photo OCR on or off for the account (the only column a client may write). */
    async setPhotoOcrConsent(id: string, enabled: boolean) {
        return await supabase
            .from("telegram_integrations")
            .update({ photo_ocr_consent: enabled ? 1 : 0 })
            .eq("id", id);
    },

    async deleteTelegramIntegration(id: string, userId: string) {
        return await supabase
            .from("telegram_integrations")
            .delete()
            .eq("id", id)
            .eq("user_id", userId);
    }
};
