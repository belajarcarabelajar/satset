import { supabase } from "./client";

const EXPORT_PAGE_SIZE = 500;

export const notesApi = {
    async getNotesCount(userId: string) {
        return await supabase
            .from("notes")
            .select("*", { count: "exact", head: true })
            .eq("user_id", userId)
            .eq("archived", false);
    },

    async getNoteById(id: string, userId: string) {
        return await supabase
            .from("notes")
            .select("id,title,content,timestamp,pinned,labels,archived,encrypted")
            .eq("id", id)
            .eq("user_id", userId)
            .maybeSingle();
    },

    // The gateway clamps every select to 500 rows, so one query would cut large
    // exports silently. The id order keeps page boundaries stable on ties.
    async getAllNotesForExport(userId: string) {
        const all = [];
        for (let from = 0; ; from += EXPORT_PAGE_SIZE) {
            const { data, error } = await supabase
                .from("notes")
                .select("id,title,content,timestamp,pinned,labels,archived,encrypted")
                .eq("user_id", userId)
                .order('pinned', { ascending: false })
                .order('timestamp', { ascending: false })
                .order('id', { ascending: true })
                .range(from, from + EXPORT_PAGE_SIZE - 1);
            if (error) return { data: null, error };
            const page = data ?? [];
            all.push(...page);
            if (page.length < EXPORT_PAGE_SIZE) return { data: all, error: null };
        }
    },

    async getNotesPaginated(userId: string, offset: number, limit: number) {
        return await supabase
            .from("notes")
            // content is intentionally excluded here: it can be very large
            // (encrypted blobs). Content is lazy-loaded via getNoteById when
            // the user opens a note. This keeps the paginated response small.
            .select("id,title,timestamp,pinned,labels,archived,encrypted")
            .eq("user_id", userId)
            .eq("archived", false)
            .order('pinned', { ascending: false })
            .order('timestamp', { ascending: false })
            .range(offset, offset + limit - 1);
    },

    async insertNote(data: {
        id: string;
        user_id: string;
        title: string;
        content: string;
        timestamp: number;
        pinned: boolean;
        labels?: string[];
        archived?: boolean;
        encrypted: boolean;
        encryption_version?: string | null;
    }) {
        return await supabase.from("notes").upsert(data);
    },

    async upsertNote(data: Record<string, unknown>) {
        return await supabase.from("notes").upsert(data);
    },

    async updateNote(id: string, userId: string, updates: Record<string, unknown>) {
        return await supabase
            .from("notes")
            .update(updates)
            .eq("id", id)
            .eq("user_id", userId);
    },

    async deleteNote(id: string, userId: string) {
        return await supabase
            .from("notes")
            .delete()
            .eq("id", id)
            .eq("user_id", userId);
    },

    // Update timestamp on pin toggle so the note re-sorts in the sidebar
    // and triggers sync with other devices.
    async toggleNotePinned(id: string, userId: string, pinnedValue: boolean) {
        return await supabase
            .from("notes")
            .update({ pinned: pinnedValue, timestamp: Date.now() })
            .eq("id", id)
            .eq("user_id", userId);
    }
};
