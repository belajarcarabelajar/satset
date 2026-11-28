/**
 * Centralized React Query key factory.
 * Ensures consistent, type-safe query keys across all hooks.
 */
export const queryKeys = {
  // ─── Subscription ───
  subscription: (mode?: string) => ['subscription', mode] as const,

  // ─── Team ───
  team: {
    all: ['team'] as const,
    detail: (userId?: string) => ['team', userId] as const,
    members: (teamId?: string) => ['team_members', teamId] as const,
    analytics: (teamId?: string) => ['team_analytics', teamId] as const,
    activity: (teamId?: string) => ['team_activity', teamId] as const,
    contributors: (teamId?: string) => ['team_contributors', teamId] as const,
    auditLogs: (teamId?: string, page?: number) => ['team_audit_logs', teamId, page] as const,
  },

  // ─── Notifications ───
  notifications: (userId?: string) => ['notifications', userId] as const,

  // ─── Community ───
  community: {
    achievements: ['community', 'achievements'] as const,
  },

  // ─── Creem Admin ───
  creemAdmin: (action?: string) => ['creem_admin', action] as const,

  // ─── Blog ───
  blog: {
    posts: (page?: number) => ['blog', 'posts', page] as const,
    search: (query: string, page?: number) => ['blog', 'search', query, page] as const,
    post: (slug: string) => ['blog', 'post', slug] as const,
    categories: ['blog', 'categories'] as const,
    category: (slug: string) => ['blog', 'category', slug] as const,
    tags: ['blog', 'tags'] as const,
    tag: (slug: string) => ['blog', 'tag', slug] as const,
    related: (postId: string) => ['blog', 'related', postId] as const,
    admin: (status?: string, page?: number) => ['blog', 'admin', status, page] as const,
    trash: (page?: number) => ['blog', 'trash', page] as const,
  },
} as const;
