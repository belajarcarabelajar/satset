import { useState, useEffect, useCallback, useRef } from "react";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { telegramApi, TELEGRAM_IMPORT_LOCKED_MESSAGE, type TelegramImportKeys } from "@/api/telegramApi";
import { createUserRealtimeChannel } from "@/utils/realtimeUtils";

/**
 * Parse a Telegram message into title and content.
 * Uses AI-generated title if available, otherwise extracts from first line.
 */
function parseTelegramMessage(
  messageText: string,
  generatedTitle: string | null | undefined,
  generatedLabels: string[] | null | undefined
): { rawTitle: string; rawContent: string; labels: string[] } {
  let rawTitle = generatedTitle || "";
  let rawContent = messageText;

  if (!rawTitle) {
    const lines = messageText.split("\n");
    const firstLine = lines[0].trim();
    rawTitle = firstLine.length > 40
      ? firstLine.substring(0, 40) + "..."
      : firstLine || "Telegram Note";

    rawContent = lines.length > 1
      ? lines.slice(1).join("\n").trim()
      : messageText;
  }

  const labels = generatedLabels && generatedLabels.length > 0
    ? generatedLabels
    : ["Telegram"];

  return { rawTitle, rawContent, labels };
}

interface TelegramInboxItem {
    id: string;
    user_id: string;
    chat_id: number;
    message_text: string;
    telegram_message_id: number | null;
    processed: boolean;
    created_at: string;
    generated_title?: string | null;
    generated_labels?: string[] | null;
}

const NO_KEYS: TelegramImportKeys = { dek: null, keyId: null };

/**
 * Telegram inbox state and import. Pass the unlocked DEK and its key ID; without
 * them imports refuse and the messages stay in the inbox.
 */
export function useTelegramInbox(keys: TelegramImportKeys = NO_KEYS) {
    const { user } = useSupabaseAuth();
    const [inboxItems, setInboxItems] = useState<TelegramInboxItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [processing, setProcessing] = useState(false);

    // Callers may keep a handler across a wait for the unlock, so imports read the
    // newest keys at call time instead of the ones captured at render.
    const keysRef = useRef(keys);
    useEffect(() => {
        keysRef.current = keys;
    }, [keys]);

    // Same for the user: each useSupabaseAuth call loads the session on its own, so a
    // click right after mount (or a handler kept across an unlock wait) can hold null.
    const userRef = useRef(user);
    useEffect(() => {
        userRef.current = user;
    }, [user]);

    const fetchInbox = useCallback(async () => {
        if (!user) {
            setInboxItems([]);
            return;
        }

        setLoading(true);
        try {
            const { data, error } = await telegramApi.getTelegramInbox(user.id);

            if (error) throw error;

            setInboxItems((data as unknown as TelegramInboxItem[]) || []);
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                 
                console.log("[ERROR]",'[useTelegramInbox] Error fetching telegram inbox:', error);
            }
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchInbox();
    }, [fetchInbox]);

    // Real-time subscription: auto-refresh inbox when the Telegram bot inserts new items
    // (or when items are deleted after processing)
    useEffect(() => {
        if (!user) return;

        const channel = createUserRealtimeChannel({
            userId: user.id,
            channelName: 'telegram-inbox',
            table: 'telegram_inbox',
            events: {
                onInsert: () => { void fetchInbox(); },
                onDelete: (old) => {
                    setInboxItems(prev => prev.filter(item => item.id !== old.id));
                },
            },
        });

        return () => { void channel.unsubscribe(); };
    }, [user, fetchInbox]);

    /**
     * Import one parsed inbox item as a v3 note. The inbox row is deleted only after
     * the note is saved, so a failed save leaves it for a retry.
     */
    const importItem = useCallback(
        async (userId: string, item: TelegramInboxItem): Promise<string | null> => {
            const { rawTitle, rawContent, labels } = parseTelegramMessage(
                item.message_text,
                item.generated_title,
                item.generated_labels
            );

            const { noteId, error } = await telegramApi.importTelegramNote(
                { userId, inboxItemId: item.id, rawTitle, rawContent, labels },
                keysRef.current
            );

            if (error && import.meta.env.DEV) {
                console.log("[ERROR]", `[useTelegramInbox] Import of inbox item ${item.id}:`, error);
            }
            return noteId;
        },
        []
    );

    /** Import every inbox item as a v3 note. */
    const processInbox = useCallback(async (): Promise<number> => {
        if (!user || inboxItems.length === 0) return 0;
        if (!keysRef.current.dek || !keysRef.current.keyId) {
            toast.error(TELEGRAM_IMPORT_LOCKED_MESSAGE);
            return 0;
        }

        setProcessing(true);
        let processedCount = 0;

        try {
            for (const item of inboxItems) {
                if (await importItem(user.id, item)) processedCount++;
            }

            if (processedCount > 0) {
                toast.success(`${processedCount} catatan dari Telegram berhasil disimpan!`);
            }

            await fetchInbox();
            return processedCount;
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                console.log("[ERROR]", '[useTelegramInbox] Process inbox error:', error);
            }
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal memproses inbox: " + msg);
            return 0;
        } finally {
            setProcessing(false);
        }
    }, [user, inboxItems, importItem, fetchInbox]);

    /**
     * Import a single item and return the new note ID, or null when nothing was saved.
     * The legacy key and salt that older callers still pass are ignored: imports use only the DEK.
     */
    const processSingleItem = useCallback(
        async (itemId: string, _legacyKey?: CryptoKey | null, _legacySalt?: Uint8Array | null): Promise<string | null> => {
            const currentUser = userRef.current ?? (await supabase.auth.getSession()).data.session?.user ?? null;
            if (!currentUser) return null;
            if (!keysRef.current.dek || !keysRef.current.keyId) {
                toast.error(TELEGRAM_IMPORT_LOCKED_MESSAGE);
                return null;
            }

            // Find item either in state or fetch it
            let item = inboxItems.find(i => i.id === itemId);
            if (!item) {
                try {
                    const { data, error } = await telegramApi.getTelegramInbox(currentUser.id)
                        .then(res => ({ ...res, data: res.data?.find(i => i.id === itemId) || null }));
                    if (error) throw error;
                    if (!data) return null;
                    item = data as unknown as TelegramInboxItem;
                } catch (error: unknown) {
                    if (import.meta.env.DEV) {
                        console.log("[ERROR]", '[useTelegramInbox] Failed to fetch single item:', error);
                    }
                    return null;
                }
            }

            setProcessing(true);
            try {
                const noteId = await importItem(currentUser.id, item);
                if (noteId) {
                    setInboxItems(prev => prev.filter(i => i.id !== itemId));
                }
                // The caller (NotificationDropdown) shows its own toast on null.
                return noteId;
            } finally {
                setProcessing(false);
            }
        },
        [inboxItems, importItem]
    );

    /**
     * Dismiss (delete) a single inbox item without saving.
     */
    const dismissItem = useCallback(
        async (itemId: string) => {
            if (!user) return;

            try {
                const { error } = await telegramApi.deleteTelegramInboxItem(itemId, user.id);

                if (error) throw error;

                setInboxItems((prev) => prev.filter((item) => item.id !== itemId));
                toast.success("Pesan dihapus dari inbox");
            } catch (error: unknown) {
                if (import.meta.env.DEV) {
                     
                    console.log("[ERROR]",'[useTelegramInbox] Dismiss error:', error);
                }
                const msg = error instanceof Error ? error.message : String(error);
                toast.error("Gagal menghapus pesan: " + msg);
            }
        },
        [user]
    );

    /**
     * Dismiss all inbox items without saving.
     */
    const dismissAll = useCallback(async () => {
        if (!user || inboxItems.length === 0) return;

        try {
            const shownIds = inboxItems.map((item) => item.id);
            const { error } = await telegramApi.deleteAllTelegramInboxItems(user.id, shownIds);

            if (error) throw error;

            setInboxItems((prev) => prev.filter((item) => !shownIds.includes(item.id)));
            toast.success("Semua pesan dihapus dari inbox");
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                 
                console.log("[ERROR]",'[useTelegramInbox] Dismiss all error:', error);
            }
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal menghapus semua pesan: " + msg);
        }
    }, [user, inboxItems]);

    const inboxCount = inboxItems.length;

    return {
        inboxItems,
        inboxCount,
        loading,
        processing,
        processInbox,
        processSingleItem,
        dismissItem,
        dismissAll,
        refetch: fetchInbox,
    };
}
