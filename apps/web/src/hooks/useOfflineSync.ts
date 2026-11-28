/**
 * useOfflineSync
 *
 * Orchestrates ALL offline-first sync behavior in a single reactive hook:
 *
 *  ① Tracks online/offline browser state
 *  ② Flushes the IndexedDB sync queue when reconnecting  (Phase 2)
 *  ③ Pulls fresh data from Supabase after flushing       (Phase 3)
 *  ④ Registers Background Sync tags (progressive)         (Phase 3)
 *  ⑤ Runs a periodic + visibility-aware sync scheduler    (Phase 3)
 *  ⑥ Dispatches 'satset-notes-refresh' after pull changes  (Phase 3)
 *
 * Full sync cycle (executed on reconnect, periodic, or visibility trigger):
 *  1. flushQueue()        — push pending local writes to Supabase
 *  2. pullRemoteNotes()   — pull remote changes, resolve conflicts
 *  3. backgroundSync()    — register SW sync tag if items remain
 *  4. dispatch event      — tell useSupabaseNotes to re-read notes
 *
 * Usage:
 *   const { isOnline, isSyncing, pendingCount, lastPullResult } =
 *     useOfflineSync(user?.id ?? null);
 */

import { useEffect, useState, useCallback, useRef } from 'react';
import { syncManager } from '@/lib/syncManager';
import { requestBackgroundSync, requestPeriodicSync } from '@/lib/backgroundSync';

/** How often the periodic scheduler fires (ms). */
const SYNC_INTERVAL = 5 * 60 * 1000; // 5 minutes

/** How long before local data is considered stale on tab focus (ms). */
const STALE_THRESHOLD = 5 * 60 * 1000; // 5 minutes

/** Subset of SyncPullResult exposed to the UI. */
export interface PullResultSummary {
  conflicts: number;
  inserted: number;
  updated: number;
  deleted: number;
}

export function useOfflineSync(userId: string | null) {
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [lastPullResult, setLastPullResult] = useState<PullResultSummary | null>(null);

  // Ref prevents triggering a second sync while one is already in flight
  const isSyncingRef = useRef(false);

  // ── Helpers ──────────────────────────────────────────────────────────────

  /** Refresh the pending-count badge. */
  const refreshPendingCount = useCallback(async () => {
    if (!userId) {
      setPendingCount(0);
      return;
    }
    try {
      const count = await syncManager.getPendingCount(userId);
      setPendingCount(count);
    } catch {
      // IndexedDB unavailable (private browsing, quota exceeded)
    }
  }, [userId]);

  // ── Full sync cycle ───────────────────────────────────────────────────────

  /**
   * Execute a complete sync cycle:
   *  1. Push pending local writes to Supabase
   *  2. Pull remote changes and resolve conflicts
   *  3. Register Background Sync tag if items remain
   *  4. Notify useSupabaseNotes to re-read (if anything changed)
   */
  const sync = useCallback(async () => {
    if (!userId || isSyncingRef.current || !navigator.onLine) return;
    isSyncingRef.current = true;
    setIsSyncing(true);

    try {
      // Step 1: Push pending writes to Supabase
      await syncManager.pushLocalDifferences(userId);

      // Step 2: Pull remote changes and resolve conflicts
      const pullResult = await syncManager.pullRemoteNotes(userId);

      if (pullResult.success) {
        setLastPullResult({
          conflicts: pullResult.conflicts,
          inserted: pullResult.inserted,
          updated: pullResult.updated,
          deleted: pullResult.deleted,
        });

        // Step 3: If pull brought any changes, tell useSupabaseNotes
        // to re-read from its data source (triggers a UI refresh).
        // This leverages the existing 'satset-notes-refresh' event
        // that useSupabaseNotes already listens to.
        const hasChanges =
          pullResult.inserted > 0 ||
          pullResult.updated > 0 ||
          pullResult.deleted > 0;

        if (hasChanges) {
          window.dispatchEvent(new Event('satset-notes-refresh'));
        }
      }

      // Step 4: Register Background Sync for any remaining queue items
      // (progressive enhancement — works even if the tab is later closed)
      const remaining = await syncManager.getPendingCount(userId);
      if (remaining > 0) {
        requestBackgroundSync().catch((err) => {
          if (import.meta.env.DEV) console.log('[WARN]', '[Sync] background sync error ignored:', err);
        });
      }
    } finally {
      isSyncingRef.current = false;
      setIsSyncing(false);
      await refreshPendingCount();

      // Update the scheduler's stale timer
      syncManager.markSynced();
    }
  }, [userId, refreshPendingCount]);

  // ── Online/offline event listeners ───────────────────────────────────────

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      sync();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Populate badge on mount
    refreshPendingCount();

    // Register Periodic Background Sync (progressive enhancement).
    // The browser decides the actual interval based on site engagement.
    if (userId) {
      requestPeriodicSync().catch((err) => {
        if (import.meta.env.DEV) console.log('[WARN]', '[Sync] periodic sync error ignored:', err);
      });
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [sync, refreshPendingCount, userId]);

  // ── Periodic + visibility-aware sync scheduler ─────────────────────────

  useEffect(() => {
    if (!userId) return;

    syncManager.startScheduler({
      intervalMs: SYNC_INTERVAL,
      staleThresholdMs: STALE_THRESHOLD,
      onSync: sync,
    });

    return () => {
      syncManager.stopScheduler();
    };
  }, [userId, sync]);

  // ── Public API ──────────────────────────────────────────────────────────

  return {
    /** Whether the device is currently online */
    isOnline,
    /** Whether a sync cycle is in progress */
    isSyncing,
    /** Number of writes pending in the sync queue */
    pendingCount,
    /** Summary of the last pull result (null until first pull) */
    lastPullResult,
    /** Manually refresh the pending count badge */
    refreshPendingCount,
    /** Manually trigger a full sync cycle */
    sync,
  };
}
