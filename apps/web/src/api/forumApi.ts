import { api } from "./client";

export const forumApi = {
  /** Atomically increment the view counter for a thread (server-side RPC). */
  async incrementThreadView(threadId: string) {
    return await api.rpc('increment_thread_view', { p_thread_id: threadId });
  },

  async upsertReadStatus(threadId: string, userId: string) {
    return await api.from('forum_read_status').upsert({
      thread_id: threadId,
      user_id: userId,
      last_read_at: new Date().toISOString()
    });
  },

  /**
   * Insert a reply, with optional file attachments (empty array if none).
   * The server sets the owner from the session.
   */
  async insertReply(threadId: string, content: string, attachments?: unknown[]) {
    return await api.from('forum_replies').insert({
      thread_id: threadId,
      content,
      attachments: attachments && attachments.length > 0 ? attachments : []
    });
  }
};
