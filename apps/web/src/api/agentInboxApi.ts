import { parsePayload, unseal } from "@satset/core";
import { api } from "./client";
import { encryptV3 } from "@/lib/e2ee/keys";
import { openInboxKey, type InboxKeyRow } from "@/lib/e2ee/inboxKey";

// /api/db answers a UNIQUE conflict with 409 "Record already exists"; the client shim
// keeps only the message, not the status.
const isDuplicateNoteError = (message: string): boolean =>
    /already exists|UNIQUE constraint failed/i.test(message);

const reasonOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * The note id is derived from the inbox item id, so an import retried after
 * "saved, but the inbox delete failed" conflicts with the first note instead of
 * adding a second one. Same derivation as telegramNoteId, in its own namespace.
 */
export const agentNoteId = async (itemId: string): Promise<string> => {
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`satset-agent-inbox:${itemId}`)
    );
    const bytes = new Uint8Array(digest).slice(0, 16);
    bytes[6] = (bytes[6] & 0x0f) | 0x80;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

/** The unlocked data key; both values are required to import. */
export interface AgentImportKeys {
    dek: CryptoKey | null;
    keyId: string | null;
}

/** A sealed note an agent sent, waiting for an unlocked device to import it. */
export interface AgentInboxItem {
    id: string;
    user_id: string;
    api_key_id: string;
    inbox_key_id: string;
    envelope: string;
    byte_size: number;
    created_at: string;
}

export type AgentImportStage = "unseal" | "payload" | "encrypt" | "insert" | "delete";

export interface AgentImportFailure {
    id: string;
    stage: AgentImportStage;
    reason: string;
}

export interface AgentImportResult {
    imported: number;
    failed: AgentImportFailure[];
}

export const AGENT_IMPORT_LOCKED_MESSAGE =
    "Kunci enkripsi belum terbuka. Catatan dari agen tetap di inbox sampai bisa dienkripsi.";

export const agentInboxApi = {
    /** Own rows only (the gateway scopes agent_inbox to the caller), oldest first. */
    async list() {
        const { data, error } = await api
            .from("agent_inbox")
            .select("id,user_id,api_key_id,inbox_key_id,envelope,byte_size,created_at")
            .order("created_at", { ascending: true });
        return { data: (data as AgentInboxItem[] | null) ?? null, error };
    },

    async discard(id: string) {
        return await api.from("agent_inbox").delete().eq("id", id);
    },
};

/**
 * Imports every pending agent item as a v3 note. Refuses while locked or without an inbox
 * key, importing and deleting nothing. Each row is deleted only after its note was saved;
 * any failure keeps the row and is reported with its stage.
 */
export const importAgentInbox = async (
    keys: AgentImportKeys,
    row: InboxKeyRow | null
): Promise<AgentImportResult> => {
    const result: AgentImportResult = { imported: 0, failed: [] };
    const { dek, keyId } = keys;
    if (!dek || !keyId || !row?.inbox_private_key_enc) return result;

    const userId = (await api.auth.getSession()).data.session?.user?.id;
    if (!userId) return result;

    const { data: items, error: listError } = await agentInboxApi.list();
    if (listError) throw new Error(listError.message);
    if (!items || items.length === 0) return result;

    // The stored public-key column is never trusted: unseal with the key derived from
    // the decrypted private key, so a swapped column cannot redirect anything.
    let inboxKey: Awaited<ReturnType<typeof openInboxKey>>;
    try {
        inboxKey = await openInboxKey(row.inbox_private_key_enc, dek);
    } catch (error: unknown) {
        result.failed = items.map((item) => ({ id: item.id, stage: "unseal" as const, reason: reasonOf(error) }));
        return result;
    }

    for (const item of items) {
        let plaintext: string;
        try {
            plaintext = await unseal(item.envelope, inboxKey.privateKey, inboxKey.publicRaw);
        } catch (error: unknown) {
            result.failed.push({ id: item.id, stage: "unseal", reason: reasonOf(error) });
            continue;
        }

        let payload: ReturnType<typeof parsePayload>;
        try {
            payload = parsePayload(plaintext);
        } catch (error: unknown) {
            result.failed.push({ id: item.id, stage: "payload", reason: reasonOf(error) });
            continue;
        }

        let noteId: string;
        let title: string;
        let content: string;
        try {
            noteId = await agentNoteId(item.id);
            [title, content] = await Promise.all([
                encryptV3(payload.title, dek, keyId),
                encryptV3(payload.content, dek, keyId),
            ]);
        } catch (error: unknown) {
            result.failed.push({ id: item.id, stage: "encrypt", reason: reasonOf(error) });
            continue;
        }

        try {
            // Plain insert, not upsert: upsert is INSERT OR REPLACE on the server and
            // would overwrite a note the user already edited after the first import.
            const { error: saveError } = await api.from("notes").insert({
                id: noteId,
                user_id: userId,
                title,
                content,
                timestamp: Date.now(),
                pinned: false,
                labels: payload.labels,
                archived: false,
                encrypted: true,
                encryption_version: "v3",
            });
            if (saveError && !isDuplicateNoteError(saveError.message)) {
                result.failed.push({ id: item.id, stage: "insert", reason: saveError.message });
                continue;
            }
        } catch (error: unknown) {
            result.failed.push({ id: item.id, stage: "insert", reason: reasonOf(error) });
            continue;
        }

        try {
            const { error: deleteError } = await agentInboxApi.discard(item.id);
            if (deleteError) {
                result.failed.push({ id: item.id, stage: "delete", reason: deleteError.message });
                continue;
            }
        } catch (error: unknown) {
            result.failed.push({ id: item.id, stage: "delete", reason: reasonOf(error) });
            continue;
        }
        result.imported++;
    }
    return result;
};
