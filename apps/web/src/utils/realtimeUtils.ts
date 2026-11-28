/**
 * @file realtimeUtils.ts
 * @description Shared Supabase Realtime channel utilities.
 * Reduces boilerplate for common postgres_changes subscription patterns.
 */

import { supabase } from '@/integrations/supabase/client';
import type { RealtimeChannel, RealtimePostgresChangesPayload } from '@supabase/supabase-js';

export interface RealtimeEventHandlers<T = unknown> {
    onInsert?: (row: T) => void;
    onUpdate?: (row: T) => void;
    onDelete?: (oldRow: Partial<T> & { id: string }) => void;
}

export interface CreateUserChannelOptions {
    /** Supabase user ID to scope the subscription */
    userId: string;
    /** Channel name prefix (will be suffixed with userId) */
    channelName: string;
    /** Database table to subscribe to */
    table: string;
    /** Event handlers for each postgres_changes event */
    events?: RealtimeEventHandlers;
}

/**
 * Creates a Supabase Realtime channel scoped to a specific user.
 * Handles subscribe/unsubscribe lifecycle automatically.
 *
 * Usage:
 * ```ts
 * const channel = createUserRealtimeChannel({
 *   userId: user.id,
 *   channelName: 'my-table',
 *   table: 'my_table',
 *   events: {
 *     onInsert: (row) => { ... },
 *     onDelete: (old) => { ... },
 *   }
 * });
 * // Clean up: channel.unsubscribe()
 * ```
 */
export function createUserRealtimeChannel({
    userId,
    channelName,
    table,
    events = {},
}: CreateUserChannelOptions): RealtimeChannel {
    const { onInsert, onUpdate, onDelete } = events;
    const filter = `user_id=eq.${userId}`;
    const fullChannelName = `${channelName}-${userId}`;

    const channel = supabase
        .channel(fullChannelName)
        .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table, filter },
            (payload: RealtimePostgresChangesPayload<T>) => {
                if (import.meta.env.DEV) {
                    console.log(`[Realtime] INSERT on ${table}:`, payload.new?.id);
                }
                onInsert?.(payload.new as T);
            }
        )
        .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table, filter },
            (payload: RealtimePostgresChangesPayload<T>) => {
                if (import.meta.env.DEV) {
                    console.log(`[Realtime] UPDATE on ${table}:`, payload.new?.id);
                }
                onUpdate?.(payload.new as T);
            }
        )
        .on(
            'postgres_changes',
            { event: 'DELETE', schema: 'public', table, filter },
            (payload: RealtimePostgresChangesPayload<T>) => {
                if (import.meta.env.DEV) {
                    console.log(`[Realtime] DELETE on ${table}:`, (payload.old as T & { id: string })?.id);
                }
                onDelete?.(payload.old as T & { id: string });
            }
        )
        .subscribe((status) => {
            if (import.meta.env.DEV) {
                if (status === 'SUBSCRIBED') {
                    console.log(`[Realtime] ✅ ${fullChannelName} active`);
                }
                if (status === 'CHANNEL_ERROR') {
                    console.log(`[Realtime] ❌ ${fullChannelName} error`);
                }
                if (status === 'TIMED_OUT') {
                    console.log(`[Realtime] ⚠️ ${fullChannelName} timed out`);
                }
            }
        });

    return channel;
}
