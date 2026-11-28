import { supabase } from "./client";

export const apiKeysApi = {
  /** Fetch all API keys for a user. `token` is aliased from `token_preview`
   *  (the first/last few chars) — the full token hash is never returned. */
  async fetchApiKeys(userId: string) {
    return await supabase
      .from("api_keys")
      .select("id, name, token:token_preview, created_at, last_used_at, expires_at, revoked")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
  },

  async insertApiKey(data: {
    user_id: string;
    token_hash: string;
    token_preview: string;
    name: string;
    expires_at: string;
  }) {
    return await supabase.from("api_keys").insert(data);
  },

  async revokeApiKey(keyId: string, userId: string) {
    return await supabase
      .from("api_keys")
      .update({ revoked: true })
      .eq("id", keyId)
      .eq("user_id", userId);
  },

  async deleteApiKey(keyId: string, userId: string) {
    return await supabase
      .from("api_keys")
      .delete()
      .eq("id", keyId)
      .eq("user_id", userId);
  },
};
