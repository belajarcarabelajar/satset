import { supabase } from "./client";
import type { Json } from "@/integrations/supabase/types";

export const forumApi = {
  /** Atomically increment the view counter for a thread (server-side RPC). */
  async incrementThreadView(threadId: string) {
    return await supabase.rpc('increment_thread_view', { p_thread_id: threadId });
  },

  async upsertReadStatus(threadId: string, userId: string) {
    return await supabase.from('forum_read_status').upsert({
      thread_id: threadId,
      user_id: userId,
      last_read_at: new Date().toISOString()
    });
  },

  /** Insert a reply, with optional file attachments (empty array if none). */
  async insertReply(threadId: string, userId: string, content: string, attachments?: Json[]) {
    return await supabase.from('forum_replies').insert({
      thread_id: threadId,
      user_id: userId,
      content,
      attachments: attachments && attachments.length > 0 ? attachments : []
    });
  }
};
