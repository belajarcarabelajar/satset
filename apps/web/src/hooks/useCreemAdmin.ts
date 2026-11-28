import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Hook for admin-only Creem operations.
 * Calls the `creem-admin` function. The server has no handler for it yet and answers 404.
 */
export function useCreemAdmin() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const callAdmin = useCallback(
    async (action: string, params: Record<string, unknown> = {}) => {
      setIsLoading(true);
      setError(null);
      try {
        const { data, error: fnError } = await supabase.functions.invoke(
          "creem-admin",
          { body: { action, ...params } }
        );
        if (fnError) throw fnError;
        if (data?.error) throw new Error(data.error);
        return data;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Unknown error";
        setError(msg);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  return { callAdmin, isLoading, error };
}
