/**
 * useSyncToast
 *
 * Shows toast notifications only when a sync cycle encounters conflicts.
 * Successful syncs complete silently to avoid unnecessary UI interruptions
 * in a notetaking app where sync happens frequently.
 *
 * Listens for the isSyncing transition (true → false) and inspects
 * lastPullResult to determine what to show.
 *
 * Toast messages (in Indonesian):
 *  - Conflict: "1 konflik terdeteksi dan diselesaikan otomatis"
 *
 * Usage:
 *   const { isSyncing, lastPullResult } = useOfflineSync(userId);
 *   useSyncToast(lastPullResult, isSyncing);
 */

import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import type { PullResultSummary } from '@/hooks/useOfflineSync';

export function useSyncToast(
  lastPullResult: PullResultSummary | null,
  isSyncing: boolean
): void {
  const prevSyncingRef = useRef(false);

  useEffect(() => {
    // Only fire when sync transitions from active → idle
    const justFinished = prevSyncingRef.current && !isSyncing;
    prevSyncingRef.current = isSyncing;

    if (!justFinished || !lastPullResult) return;

    const { conflicts } = lastPullResult;

    // Show conflict toast only — successful syncs are silent
    if (conflicts > 0) {
      toast.info(
        `${conflicts} konflik terdeteksi dan diselesaikan otomatis`,
        { duration: 5000 }
      );
    }
  }, [isSyncing, lastPullResult]);
}
