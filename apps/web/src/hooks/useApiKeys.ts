import { useState, useEffect, useCallback } from "react";
import { apiKeysApi } from "@/api/apiKeysApi";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { toast } from "sonner";
import { generateToken, hashToken, getTokenPreview, createExpiryDate, isExpired } from "@/utils/apiKeyUtils";

/** Default API key validity period in days */
const DEFAULT_EXPIRY_DAYS = 90;

interface ApiKey {
    id: string;
    name: string;
    token: string;
    created_at: string;
    last_used_at: string | null;
    expires_at: string | null;
    revoked: boolean;
}

export function useApiKeys() {
    const { user } = useSupabaseAuth();
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);

    const fetchApiKeys = useCallback(async () => {
        if (!user) return;

        try {
            const { data, error } = await apiKeysApi.fetchApiKeys(user.id);

            if (error) throw error;
            setApiKeys((data as unknown as ApiKey[]) || []);
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                 
                console.log("[ERROR]",'[useApiKeys] Error fetching API keys:', error);
            }
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        fetchApiKeys();
    }, [fetchApiKeys]);

    const generateApiKey = useCallback(
        async (name: string = "Obsidian Sync"): Promise<string | null> => {
            if (!user) return null;

            setGenerating(true);

            try {
                const token = generateToken();
                const tokenHash = await hashToken(token);
                const tokenPreview = getTokenPreview(token);
                const expiresAt = createExpiryDate(DEFAULT_EXPIRY_DAYS);

                const { error } = await apiKeysApi.insertApiKey({
                    user_id: user.id,
                    token_hash: tokenHash,
                    token_preview: tokenPreview,
                    name,
                    expires_at: expiresAt,
                });

                if (error) throw error;

                await fetchApiKeys();
                toast.success(`API key generated (expires in ${DEFAULT_EXPIRY_DAYS} days)`);
                return token;
            } catch (error: unknown) {
                const msg = error instanceof Error ? error.message : String(error);
                toast.error("Failed to generate API key: " + msg);
                return null;
            } finally {
                setGenerating(false);
            }
        },
        [user, fetchApiKeys]
    );

    const revokeApiKey = useCallback(
        async (keyId: string) => {
            if (!user) return;

            try {
                const { error } = await apiKeysApi.revokeApiKey(keyId, user.id);

                if (error) throw error;

                await fetchApiKeys();
                toast.success("API key revoked");
            } catch (error: unknown) {
                const msg = error instanceof Error ? error.message : String(error);
                toast.error("Failed to revoke API key: " + msg);
            }
        },
        [user, fetchApiKeys]
    );

    const deleteApiKey = useCallback(
        async (keyId: string) => {
            if (!user) return;

            try {
                const { error } = await apiKeysApi.deleteApiKey(keyId, user.id);

                if (error) throw error;

                await fetchApiKeys();
                toast.success("API key deleted");
            } catch (error: unknown) {
                const msg = error instanceof Error ? error.message : String(error);
                toast.error("Failed to delete API key: " + msg);
            }
        },
        [user, fetchApiKeys]
    );

    const activeKeys = apiKeys.filter((k) => !k.revoked && !isExpired(k.expires_at));
    const revokedKeys = apiKeys.filter((k) => k.revoked);
    const expiredKeys = apiKeys.filter((k) => !k.revoked && isExpired(k.expires_at));

    return {
        apiKeys,
        activeKeys,
        revokedKeys,
        expiredKeys,
        loading,
        generating,
        generateApiKey,
        revokeApiKey,
        deleteApiKey,
        isExpired,
        refetch: fetchApiKeys,
    };
}
