import { useState, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { api } from "@/api/client";
import { useAuth } from "@/hooks/useAuth";
import { useE2ee } from "@/hooks/useE2ee";
import {
    agentInboxApi,
    importAgentInbox,
    AGENT_IMPORT_LOCKED_MESSAGE,
    type AgentImportStage,
    type AgentInboxItem,
} from "@/api/agentInboxApi";
import type { InboxKeyRow } from "@/lib/e2ee/inboxKey";

export interface AgentItemError {
    stage: AgentImportStage;
    reason: string;
}

const loadInboxKeyRow = async (userId: string): Promise<InboxKeyRow | null> => {
    const { data, error } = await api
        .from("user_keys")
        .select("inbox_public_key,inbox_private_key_enc,inbox_key_id,inbox_key_created_at")
        .eq("user_id", userId)
        .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as InboxKeyRow | null) ?? null;
};

/**
 * Agent inbox state and import, the counterpart of useTelegramInbox. Imports use the
 * unlocked DEK from useE2ee; while locked they refuse and the items stay in the inbox.
 * Items that fail keep their error until the next import or a discard.
 */
const listInbox = async (): Promise<AgentInboxItem[]> => {
    const { data, error } = await agentInboxApi.list();
    if (error) throw new Error(error.message);
    return data ?? [];
};

const logFetchError = (error: unknown) => {
    if (import.meta.env.DEV) {
        console.log("[ERROR]", "[useAgentInbox] Error fetching agent inbox:", error);
    }
};

export function useAgentInbox() {
    const { user } = useAuth();
    const { dek, keyId } = useE2ee();
    const [items, setItems] = useState<AgentInboxItem[]>([]);
    const [errors, setErrors] = useState<Record<string, AgentItemError>>({});
    const [loading, setLoading] = useState(true);
    const [importing, setImporting] = useState(false);

    // A handler kept across an unlock wait reads the newest keys at call time.
    const keysRef = useRef({ dek, keyId });
    useEffect(() => {
        keysRef.current = { dek, keyId };
    }, [dek, keyId]);

    const fetchInbox = useCallback(async () => {
        if (!user) {
            setItems([]);
            return;
        }
        setLoading(true);
        try {
            setItems(await listInbox());
        } catch (error: unknown) {
            logFetchError(error);
        } finally {
            setLoading(false);
        }
    }, [user]);

    // Initial load on mount and when the user changes. State is set only after the await, and a
    // reply that arrives after the user changed or the hook unmounted is dropped.
    useEffect(() => {
        let cancelled = false;
        const load = user ? listInbox() : Promise.resolve<AgentInboxItem[]>([]);
        load
            .then((rows) => {
                if (!cancelled) setItems(rows);
            })
            .catch(logFetchError)
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [user]);

    /** Imports every pending item and returns how many became notes. */
    const importAll = useCallback(async (): Promise<number> => {
        if (!user) return 0;
        const keys = keysRef.current;
        if (!keys.dek || !keys.keyId) {
            toast.error(AGENT_IMPORT_LOCKED_MESSAGE);
            return 0;
        }

        setImporting(true);
        try {
            const row = await loadInboxKeyRow(user.id);
            if (!row?.inbox_private_key_enc) {
                toast.error("Kunci inbox agen belum dibuat. Hubungkan agen dari halaman Integrasi.");
                return 0;
            }
            const { imported, failed } = await importAgentInbox(keys, row);
            setErrors(Object.fromEntries(failed.map((f) => [f.id, { stage: f.stage, reason: f.reason }])));
            if (imported > 0) {
                toast.success(`${imported} catatan dari agen berhasil disimpan!`);
                window.dispatchEvent(new CustomEvent("satset-notes-refresh"));
            }
            if (failed.length > 0) {
                toast.error(`${failed.length} catatan dari agen gagal diimpor.`);
            }
            return imported;
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal mengimpor inbox agen: " + msg);
            return 0;
        } finally {
            await fetchInbox();
            setImporting(false);
        }
    }, [user, fetchInbox]);

    /** Deletes one item without saving it. */
    const discard = useCallback(async (itemId: string) => {
        if (!user) return;
        try {
            const { error } = await agentInboxApi.discard(itemId);
            if (error) throw new Error(error.message);
            setItems((prev) => prev.filter((item) => item.id !== itemId));
            setErrors((prev) => {
                const next = { ...prev };
                delete next[itemId];
                return next;
            });
            toast.success("Catatan dari agen dihapus dari inbox");
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal menghapus catatan dari agen: " + msg);
        }
    }, [user]);

    return {
        items,
        count: items.length,
        errors,
        loading,
        importing,
        importAll,
        discard,
        refetch: fetchInbox,
    };
}

export type AgentInbox = ReturnType<typeof useAgentInbox>;
