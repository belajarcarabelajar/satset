export interface ForumCategory {
    id: string;
    name: string;
    slug: string;
    description: string;
    icon: string;
    color: string;
    is_restricted: boolean;
    thread_count: number;
    sort_order: number;
}

export interface ForumThread {
    id: string;
    title: string;
    content: string;
    is_pinned: boolean;
    is_locked: boolean;
    reply_count: number;
    view_count: number;
    created_at: string;
    last_reply_at: string | null;
    profiles: {
        display_name: string;
        avatar_url: string | null;
    };
    forum_categories?: {
        name: string;
        slug: string;
        color: string;
        icon: string;
        is_restricted?: boolean;
    };
}

export type SortOption = 'newest' | 'active' | 'mostViewed';
