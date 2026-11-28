import { supabase } from "./client";

export const sharedNoteApi = {
  /** Fetch a shared note by its public token (read-only, no auth required). */
  async getSharedNoteByToken(token: string) {
    return await supabase.rpc('get_shared_note_by_token', { token_val: token });
  },

  /** Import a shared note; title and content must already be v3 ciphertext under the caller's DEK. */
  async importSharedNote(token: string, v3Title: string, v3Content: string) {
    // @ts-expect-error — RPC not in generated types (custom SQL function)
    return await supabase.rpc('import_shared_note', {
      p_token: token,
      p_title: v3Title,
      p_content: v3Content,
    });
  },

  /** Get the existing shared link for a note owned by the current user. */
  async getMySharedLink(noteId: string) {
    // @ts-expect-error — RPC not in generated types (custom SQL function)
    return await supabase.rpc('get_my_shared_link', {
      p_note_id: noteId
    });
  }
};
