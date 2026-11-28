import { useState, useEffect, useCallback } from "react";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { toast } from "sonner";
import { telegramApi } from "@/api/telegramApi";

interface TelegramIntegration {
    id: string;
    user_id: string;
    chat_id: number | null;
    pairing_code: string | null;
    paired: boolean;
    bot_token_hint: string | null;
    created_at: string;
}

export function useTelegramIntegration() {
    const { user } = useSupabaseAuth();
    const [integration, setIntegration] = useState<TelegramIntegration | null>(null);
    const [loading, setLoading] = useState(true);
    const [pairing, setPairing] = useState(false);

    const fetchIntegration = useCallback(async () => {
        if (!user) {
            setIntegration(null);
            setLoading(false);
            return;
        }

        try {
            const { data, error } = await telegramApi.getTelegramIntegration(user.id);

            if (error && error.code !== "PGRST116") {
                // PGRST116 = no rows found (not an error for us)
                if (import.meta.env.DEV) {
                     
                    console.log("[ERROR]",'[useTelegramIntegration] Error fetching Telegram integration:', error);
                }
            }

            setIntegration((data as TelegramIntegration) || null);
        } catch {
            // No integration found
            setIntegration(null);
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchIntegration();
    }, [fetchIntegration]);

    /**
     * Asks the server for a new pairing code. The server replaces the caller's unpaired rows,
     * so the code shown is the one stored, and the row id changes.
     */
    const startPairing = useCallback(async (): Promise<string | null> => {
        if (!user) return null;

        setPairing(true);
        try {
            const { data, error } = await telegramApi.requestPairingCode();
            if (error || !data) throw error ?? new Error("No pairing code");

            await fetchIntegration();
            toast.success("Kode pairing berhasil dibuat");
            return data.pairing_code;
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                console.log("[ERROR]",'[useTelegramIntegration] Pairing error:', error);
            }
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal membuat kode pairing: " + msg);
            return null;
        } finally {
            setPairing(false);
        }
    }, [user, fetchIntegration]);

    /**
     * Polls the caller's latest row: the row a new code created is not the one loaded
     * before, so polling by an earlier id would never see the pairing.
     */
    const checkPairingStatus = useCallback(async (): Promise<boolean> => {
        if (!user) return false;

        const { data, error } = await telegramApi.getTelegramIntegration(user.id);
        if (error || !data) return false;

        const latest = data as TelegramIntegration;
        if (latest.paired === true) {
            setIntegration(latest);
            return true;
        }
        return false;
    }, [user]);

    /**
     * Disconnect Telegram integration (delete the record).
     */
    const disconnect = useCallback(async () => {
        if (!user || !integration) return;

        try {
            const { error } = await telegramApi.deleteTelegramIntegration(integration.id, user.id);

            if (error) throw error;

            setIntegration(null);
            toast.success("Telegram berhasil diputuskan");
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                 
                console.log("[ERROR]",'[useTelegramIntegration] Disconnect error:', error);
            }
            const msg = error instanceof Error ? error.message : String(error);
            toast.error("Gagal memutuskan Telegram: " + msg);
        }
    }, [user, integration]);

    const isConnected = integration?.paired === true;
    const pairingCode = integration?.pairing_code || null;

    return {
        integration,
        isConnected,
        pairingCode,
        loading,
        pairing,
        startPairing,
        checkPairingStatus,
        disconnect,
        refetch: fetchIntegration,
    };
}
