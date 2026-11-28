/**
 * @file useRealtimeNotes.ts
 * @description React hook that subscribes to `api.channel` (a no-op stub on
 * the D1 client, so no events arrive today) for row change events on the
 * `notes` table, scoped to the authenticated user.
 *
 * Emits typed callbacks for INSERT, UPDATE, and DELETE events so that
 * callers can update shared UI state without polling.
 *
 * Usage:
 * ```ts
 * useRealtimeNotes({
 *   userId: user?.id,
 *   onInsert: (raw) => { ... },
 *   onUpdate: (raw) => { ... },
 *   onDelete: (id) => { ... },
 * });
 * ```
 */

import { useEffect, useRef } from 'react';
import { api } from '@/api/client';
import { createUserRealtimeChannel } from '@/utils/realtimeUtils';
import type { RealtimeChannel } from '@/api/types';

/** Raw note row shape as received in realtime channel payloads. */
export interface RealtimeNotePayload {
  id: string;
  user_id: string;
  title: string;
  content?: string | null;
  timestamp: number;
  pinned: boolean;
  labels: string[];
  archived: boolean;
  encrypted: boolean;
}

export interface UseRealtimeNotesProps {
  /** Authenticated user ID. Subscription is skipped when undefined. */
  userId: string | undefined;
  /**
   * Called when a new note is inserted in the DB by another session.
   * Receives the raw (possibly encrypted) note row.
   */
  onInsert?: (note: RealtimeNotePayload) => void;
  /**
   * Called when an existing note is updated in the DB by another session.
   * Receives the new raw (possibly encrypted) note row.
   */
  onUpdate?: (note: RealtimeNotePayload) => void;
  /**
   * Called when a note is deleted in the DB by another session.
   * Receives the deleted note's ID.
   */
  onDelete?: (noteId: string) => void;
}

/**
 * Subscribes to Realtime Postgres changes on the `notes` table for the
 * given user. Unsubscribes automatically on unmount or when `userId` changes.
 */
export function useRealtimeNotes({
  userId,
  onInsert,
  onUpdate,
  onDelete,
}: UseRealtimeNotesProps) {
  // Stable refs so the subscribe effect never has to re-run just because
  // the parent passed new callback function references.
  const onInsertRef = useRef(onInsert);
  const onUpdateRef = useRef(onUpdate);
  const onDeleteRef = useRef(onDelete);

  useEffect(() => { onInsertRef.current = onInsert; }, [onInsert]);
  useEffect(() => { onUpdateRef.current = onUpdate; }, [onUpdate]);
  useEffect(() => { onDeleteRef.current = onDelete; }, [onDelete]);

  useEffect(() => {
    if (!userId) return;

    const channel: RealtimeChannel = createUserRealtimeChannel({
      userId,
      channelName: 'notes',
      table: 'notes',
      events: {
        onInsert: (row) => onInsertRef.current?.(row),
        onUpdate: (row) => onUpdateRef.current?.(row),
        onDelete: (old) => { if (old.id) onDeleteRef.current?.(old.id); },
      },
    });

    return () => {
      if (import.meta.env.DEV) {
        console.log('[Realtime] Unsubscribing notes channel for user:', userId);
      }
      void api.removeChannel(channel);
    };
  }, [userId]);
}
