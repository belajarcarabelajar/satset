/**
 * pwaNotesQueue.ts
 *
 * Backward-compatible replacement for the original raw-IndexedDB stub.
 * Now backed by Dexie (src/lib/db.ts) for reliable, transactional storage.
 *
 * The public API — queueNoteForSync() — is unchanged so existing call-sites
 * in useSupabaseNotes.ts continue to work without modification.
 *
 * The queue is processed by flushQueue() in src/lib/offline-store.ts,
 * which is triggered automatically by useOfflineSync when the device
 * comes back online.
 */

import { syncManager } from '@/lib/syncManager';

export interface QueuePayload {
  /** Note UUID */
  id: string;
  /** Partial note fields that were updated (may be encrypted ciphertext) */
  updates: Record<string, unknown>;
  user_id: string;
  /** Unix epoch ms timestamp of the update */
  ts: number;
}

/**
 * Queue a failed note update for later sync with Supabase.
 *
 * Called from useSupabaseNotes whenever a network request fails inside
 * the updateNote handler. The item is persisted in IndexedDB and flushed
 * automatically when the device reconnects (via useOfflineSync).
 */
export function queueNoteForSync(item: QueuePayload): void {
  // Fire-and-forget: called from a synchronous catch block, cannot await.
  // Promise rejection is silently discarded to avoid unhandled-rejection noise.
  syncManager.enqueueOperation(
    'update',
    item.id,
    item.user_id,
    {
      id: item.id,
      ...(item.updates as Record<string, unknown>),
      timestamp: item.ts,
    } as Parameters<typeof syncManager.enqueueOperation>[3]
  ).catch(() => {
    // Silently ignore: IndexedDB unavailable (private browsing, quota exceeded)
  });
}

