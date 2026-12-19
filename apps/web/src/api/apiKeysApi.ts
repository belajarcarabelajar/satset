import { api } from "./client";

/** What a key may do, fixed at insert: write to the agent inbox, or read note ciphertext for sync. */
export type ApiKeyScope = "inbox" | "notes:read";

export const apiKeysApi = {
  /** Fetch all API keys for a user. `token` is copied from `token_preview`
   *  (the first/last few chars) — the full token hash is never returned.
   *  The D1 gateway compiles plain column names only and drops a PostgREST
   *  alias such as `token:token_preview`, so the rename happens here. */
  async fetchApiKeys(userId: string) {
    const res = await api
      .from("api_keys")
      .select("id, name, token_preview, created_at, last_used_at, expires_at, revoked, scope")
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (!Array.isArray(res.data)) return res;
    return {
      ...res,
      data: res.data.map(({ token_preview, ...row }: { token_preview?: string | null }) => ({ ...row, token: token_preview ?? "" })),
    };
  },

  async insertApiKey(data: {
    user_id: string;
    token_hash: string;
    token_preview: string;
    name: string;
    expires_at: string;
    scope?: ApiKeyScope;
  }) {
    return await api.from("api_keys").insert(data);
  },

  async revokeApiKey(keyId: string, userId: string) {
    return await api
      .from("api_keys")
      .update({ revoked: true })
      .eq("id", keyId)
      .eq("user_id", userId);
  },

  async deleteApiKey(keyId: string, userId: string) {
    return await api
      .from("api_keys")
      .delete()
      .eq("id", keyId)
      .eq("user_id", userId);
  },
};
