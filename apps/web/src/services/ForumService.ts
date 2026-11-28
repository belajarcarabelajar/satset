
import { supabase } from '@/integrations/supabase/client';
import type { ForumCategory, ForumThread, SortOption } from '@/types/forum';

export type { ForumCategory, ForumThread, SortOption };

export const forumService = {
    // Get all categories sorted by sort_order
    async getCategories() {
        const { data, error } = await supabase
            .from('forum_categories')
            .select('id, name, slug, description, icon, color, is_restricted, thread_count, sort_order')
            .order('sort_order');

        if (error) throw error;
        return data as unknown as ForumCategory[];
    },

    // Get latest threads (for forum home page)
    async getLatestThreads(limit: number = 10) {
        const { data, error } = await supabase
            .from('forum_threads')
            .select(`
                *,
                forum_categories(name, slug, color, icon, is_restricted),
                profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)
            `)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) throw error;
        return data as unknown as ForumThread[];
    },

    // Get all threads with pagination and sorting.
    // Pagination is zero-indexed: page 0 = first `limit` items.
    async getAllThreads(
        options: {
            sortBy: SortOption;
            page: number;
            limit: number;
        }
    ) {
        const { sortBy, page, limit } = options;
        const start = page * limit;
        const end = start + limit - 1;

        let query = supabase
            .from('forum_threads')
            .select(`
        *,
        forum_categories(name, slug, color, icon, is_restricted),
        profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)
      `);

        // Apply sorting
        switch (sortBy) {
            case 'newest':
                query = query.order('is_pinned', { ascending: false })
                    .order('created_at', { ascending: false });
                break;
            case 'active':
                query = query.order('is_pinned', { ascending: false })
                    .order('last_reply_at', { ascending: false, nullsFirst: false });
                break;
            case 'mostViewed':
                query = query.order('is_pinned', { ascending: false })
                    .order('view_count', { ascending: false });
                break;
        }

        query = query.range(start, end);

        const { data, error } = await query;

        if (error) throw error;
        return data as unknown as ForumThread[];
    },

    // Get single category by slug
    async getCategoryBySlug(slug: string) {
        const { data, error } = await supabase
            .from('forum_categories')
            .select('id, name, slug, description, icon, color, is_restricted, thread_count, sort_order')
            .eq('slug', slug)
            .single();

        if (error) throw error;
        return data as unknown as ForumCategory;
    },

    // Get threads by category ID with pagination and sorting
    async getThreadsByCategory(
        categoryId: string,
        options: {
            sortBy: SortOption;
            page: number;
            limit: number
        }
    ) {
        const { sortBy, page, limit } = options;
        const start = page * limit;
        const end = start + limit - 1;

        let query = supabase
            .from('forum_threads')
            .select('*, profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)')
            .eq('category_id', categoryId);

        // Sorting: pinned threads first, then by selected criterion
        switch (sortBy) {
            case 'newest':
                query = query.order('is_pinned', { ascending: false })
                    .order('created_at', { ascending: false });
                break;
            case 'active':
                query = query.order('is_pinned', { ascending: false })
                    .order('last_reply_at', { ascending: false, nullsFirst: false });
                break;
            case 'mostViewed':
                query = query.order('is_pinned', { ascending: false })
                    .order('view_count', { ascending: false });
                break;
        }

        query = query.range(start, end);

        const { data, error } = await query;

        if (error) throw error;
        return data as unknown as ForumThread[];
    },

    // Get single thread by ID
    async getThreadById(threadId: string) {
        const { data, error } = await supabase
            .from('forum_threads')
            .select(`
          *,
          forum_categories(name, slug, color, icon),
          profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)
        `)
            .eq('id', threadId)
            .single();

        if (error) throw error;
        return data as unknown as ForumThread;
    }
};
