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
} as const;
