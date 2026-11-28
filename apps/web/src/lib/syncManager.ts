import { db } from '@/lib/db';
import type { LocalNote, SyncOperation, SyncQueueItem, ConflictResolution } from '@/lib/db';
import { supabase } from '@/integrations/supabase/client';
import { detectConflict, resolveConflict, logConflict } from '@/lib/conflictResolver';
import { isV3 } from '@/lib/e2ee/keys';
export interface SyncSchedulerOptions {
  intervalMs?: number;
  staleThresholdMs?: number;
  onSync: () => Promise<void>;
}

const DEFAULT_INTERVAL = 5 * 60 * 1000;       // 5 minutes
const DEFAULT_STALE_THRESHOLD = 5 * 60 * 1000; // 5 minutes
const MAX_RETRIES = 5;
// Same text as UNREADABLE_MARKER in hooks/useNotesFetcher.ts (that module imports this
// one). It is display text for a failed decryption and must never replace stored content.
const UNREADABLE_PLACEHOLDER = '[Unreadable]';

export interface SyncPullResult {
  inserted: number;
  updated: number;
  deleted: number;
  conflicts: number;
  remoteCount: number;
  success: boolean;
  error?: string;
}

export class SyncManager {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private lastSyncAt: number = 0;
  private isSyncing: boolean = false;
  private isDestroyed: boolean = false;
  private intervalMs: number = DEFAULT_INTERVAL;
  private staleThresholdMs: number = DEFAULT_STALE_THRESHOLD;
  private onSyncCallback?: () => Promise<void>;

  // ──────────────────────────────────────────────────────────────────────────
  // ── 1. Helper Database Operations (IndexedDB CRUD for local notes) ────────
  // ──────────────────────────────────────────────────────────────────────────

  async getLocalNotes(userId: string): Promise<LocalNote[]> {
    const notes = await db.notes
      .where('user_id')
      .equals(userId)
      .toArray();

    return notes.sort((a, b) => {
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;
      return b.timestamp - a.timestamp;
    });
  }

  async getLocalNote(noteId: string): Promise<LocalNote | undefined> {
    return db.notes.get(noteId);
  }

  async seedLocalNotes(
    userId: string,
    remoteNotes: Array<Omit<LocalNote, 'synced_at'>>
  ): Promise<void> {
    if (!remoteNotes.length) return;

    const now = Date.now();

    await db.transaction('rw', db.notes, async () => {
      for (const remote of remoteNotes) {
        const existing = await db.notes.get(remote.id);
        if (existing && existing.timestamp > remote.timestamp) continue;
        // When seeding from a metadata-only list fetch (no content), preserve
        // existing content in IndexedDB so offline notes don't become empty.
        if (existing && existing.content && (remote.content === null || remote.content === '')) {
          await db.notes.update(remote.id, {
            title: remote.title,
            timestamp: remote.timestamp,
            pinned: remote.pinned,
            labels: remote.labels,
            archived: remote.archived,
            encrypted: remote.encrypted,
            synced_at: now,
            contentLoaded: existing.contentLoaded ?? true,
          });
          continue;
        }
        await db.notes.put({
          ...remote,
          user_id: userId,
          synced_at: now,
          contentLoaded: remote.contentLoaded ?? ('content' in remote && remote.content !== undefined),
        });
      }
    });
  }

  async putLocalNote(note: LocalNote): Promise<void> {
    await db.notes.put(note);
  }

  async deleteLocalNote(noteId: string): Promise<void> {
    await db.notes.delete(noteId);
  }

  async clearLocalData(userId: string): Promise<void> {
    await db.transaction('rw', db.notes, db.sync_queue, db.conflict_log, async () => {
      await db.notes.where('user_id').equals(userId).delete();
      await db.sync_queue.where('user_id').equals(userId).delete();
      await db.conflict_log.where('user_id').equals(userId).delete();
    });
  }

  // ──────────────────────────────────────────────────────────────────────────
  // ── 2. Queue Management ───────────────────────────────────────────────────
  // ──────────────────────────────────────────────────────────────────────────

  async enqueueOperation(
    operation: SyncOperation,
    noteId: string,
    userId: string,
    payload: Partial<Omit<LocalNote, 'synced_at'>>
  ): Promise<void> {
    const existing = await db.sync_queue
      .where('note_id')
      .equals(noteId)
      .first();

    if (existing?.id !== undefined) {
      await db.sync_queue.update(existing.id, {
        // A queued delete is terminal: a later edit must not resurrect the note.
        operation: existing.operation === 'delete' ? 'delete' : operation,
        payload: { ...existing.payload, ...payload },
        created_at: Date.now(),
        // A new change re-arms an item that had given up after MAX_RETRIES.
        retries: 0,
        failed_at: undefined,
      });
    } else {
      await db.sync_queue.add({
        operation,
        note_id: noteId,
        user_id: userId,
        payload,
        created_at: Date.now(),
        retries: 0,
      });
    }
  }

  /**
   * Removes the queue entry of a note unless it was enqueued again after
   * `unchangedSince` (Unix epoch ms); a newer entry holds an edit that still
   * has to be pushed. Resolves to true when an entry was removed.
   */
  async dequeueOperation(noteId: string, unchangedSince: number): Promise<boolean> {
    const entry = await db.sync_queue
      .where('note_id')
      .equals(noteId)
      .first();

    if (entry?.id === undefined || entry.created_at > unchangedSince) return false;
    await db.sync_queue.delete(entry.id);
    return true;
  }

  // enqueueOperation rewrites created_at on every change, so a different value
  // means an edit was queued while this item was being pushed: keep that entry.
  private async deleteQueueItemIfUnchanged(item: SyncQueueItem): Promise<void> {
    if (item.id === undefined) return;
    const current = await db.sync_queue.get(item.id);
    if (current && current.created_at !== item.created_at) return;
    await db.sync_queue.delete(item.id);
  }

  async getPendingQueue(userId: string): Promise<SyncQueueItem[]> {
    return db.sync_queue
      .where('user_id')
      .equals(userId)
      .toArray();
  }

  async getPendingCount(userId: string): Promise<number> {
    return db.sync_queue.where('user_id').equals(userId).count();
  }

  // ──────────────────────────────────────────────────────────────────────────
  // ── 3. Synchronization (Push & Pull) ──────────────────────────────────────
  // ──────────────────────────────────────────────────────────────────────────

  async pushLocalDifferences(userId: string): Promise<void> {
    const items = await this.getPendingQueue(userId);
    if (!items.length) return;

    for (const item of items) {
      if (item.id === undefined) continue;
      if (item.failed_at !== undefined) continue;

      // Set when the queued payload changed the note that was sent.
      let pushedNote: LocalNote | undefined;

      try {
        if (item.operation === 'delete') {
          const { error } = await supabase
            .from('notes')
            .delete()
            .eq('id', item.note_id)
            .eq('user_id', userId);
          if (error) throw error;
        } else {
          const storedNote = await db.notes.get(item.note_id);
          if (!storedNote) {
            await this.deleteQueueItemIfUnchanged(item);
            continue;
          }

          // The queued payload is the offline edit; the IndexedDB row may predate
          // it. A payload older than the row lost to a newer copy and is ignored.
          const payloadIsCurrent =
            item.payload.timestamp === undefined || item.payload.timestamp >= storedNote.timestamp;
          const queuedFields = Object.fromEntries(
            Object.entries(item.payload).filter(
              ([, value]) => value !== undefined && value !== UNREADABLE_PLACEHOLDER
            )
          ) as Partial<LocalNote>;
          const localNote: LocalNote = payloadIsCurrent
            ? { ...storedNote, ...queuedFields, id: storedNote.id, user_id: storedNote.user_id }
            : storedNote;
          if (payloadIsCurrent) pushedNote = localNote;

          // OCC Guard: Check if remote note is newer before upserting
          // This prevents TOCTOU race conditions where an older offline
          // edit overwrites a newer edit from another device.
          const { data: remoteCheck } = await supabase
            .from('notes')
            .select('timestamp')
            .eq('id', localNote.id)
            .eq('user_id', userId)
            .maybeSingle();

          if (remoteCheck && remoteCheck.timestamp > localNote.timestamp) {
            // Remote is newer — skip this push rather than merge, because
            // merging encrypted content is not possible client-side without
            // decryption. The pull phase will bring in the remote version.
            if (import.meta.env.DEV) {
               
              console.log(`[SyncManager] Skipping push for note ${item.note_id}: remote timestamp (${remoteCheck.timestamp}) > local (${localNote.timestamp})`);
            }
            await this.deleteQueueItemIfUnchanged(item);
            continue;
          }

          const { error } = await supabase
            .from('notes')
            .upsert({
              id: localNote.id,
              user_id: localNote.user_id,
              title: localNote.title,
              content: localNote.content,
              timestamp: localNote.timestamp,
              pinned: localNote.pinned,
              labels: localNote.labels,
              archived: localNote.archived,
              encrypted: localNote.encrypted,
              // Legacy rows keep their previous payload; only v3 rows declare a version.
              ...(isV3(localNote.title) || isV3(localNote.content) ? { encryption_version: 'v3' } : {}),
            });
          if (error) throw error;
        }

        await this.deleteQueueItemIfUnchanged(item);
        if (pushedNote) {
          // Re-read: an edit written while the request was pending must survive.
          const current = await db.notes.get(item.note_id);
          if (current && current.timestamp <= pushedNote.timestamp) {
            await db.notes.put(pushedNote);
          }
        }
        await db.notes
          .where('id')
          .equals(item.note_id)
          .modify({ synced_at: Date.now() });

      } catch (error: unknown) {
        // The server only refuses rows it does not have yet, so retrying cannot succeed; a
        // refused create never reached the server and its local copy would stay a ghost note.
        if ((error as { code?: unknown } | null)?.code === 'note_limit') {
          await this.deleteQueueItemIfUnchanged(item);
          if (item.operation === 'create') await db.notes.delete(item.note_id);
          continue;
        }
        const newRetries = (item.retries ?? 0) + 1;
        // Keep the item after the last retry so the change is never dropped
        // silently; it stays in getPendingCount and logout warns about it.
        await db.sync_queue.update(
          item.id,
          newRetries >= MAX_RETRIES
            ? { retries: newRetries, failed_at: Date.now() }
            : { retries: newRetries }
        );
      }
    }
  }

  async pullRemoteNotes(userId: string): Promise<SyncPullResult> {
    const result: SyncPullResult = {
      inserted: 0,
      updated: 0,
      deleted: 0,
      conflicts: 0,
      remoteCount: 0,
      success: false,
    };

    try {
      // ── Phase 1: Metadata-only scan ─────────────────────────────────────
      // Fetch only id + timestamp for ALL remote notes. This is a tiny
      // payload (~40 bytes per note vs ~27KB+) that lets us detect which
      // notes actually need a full content fetch.
      const SCAN_BATCH_SIZE = 1000;
      let scanOffset = 0;
      const allRemoteMeta: Array<{ id: string; timestamp: number }> = [];

      while (true) {
        const { data: batch, error } = await supabase
          .from('notes')
          .select('id,timestamp')
          .eq('user_id', userId)
          // Offset paging needs a column that never changes between pages.
          .order('id', { ascending: true })
          .range(scanOffset, scanOffset + SCAN_BATCH_SIZE - 1);

        if (error) {
          result.error = error.message;
          return result;
        }

        if (!batch || batch.length === 0) break;
        allRemoteMeta.push(...batch);
        if (batch.length < SCAN_BATCH_SIZE) break;
        scanOffset += SCAN_BATCH_SIZE;
      }

      result.remoteCount = allRemoteMeta.length;

      // Build local map for comparison
      const localNotes = await db.notes
        .where('user_id')
        .equals(userId)
        .toArray();
      const localMap = new Map(localNotes.map((n) => [n.id, n]));

      // Identify which notes need a full content fetch:
      //  - New notes (not in local IndexedDB)
      //  - Changed notes (remote timestamp differs from local)
      const idsToFetch: string[] = [];
      for (const meta of allRemoteMeta) {
        const local = localMap.get(meta.id);
        if (!local || local.timestamp !== meta.timestamp) {
          idsToFetch.push(meta.id);
        }
      }

      // ── Phase 2: Targeted content fetch ─────────────────────────────────
      // Only fetch full content for notes that are new or changed.
      // For a user with 585 notes where 0 changed, this fetches 0 bytes
      // instead of 15MB.
      const CONTENT_BATCH_SIZE = 50; // Fetch in smaller batches by ID
      const changedRemoteData: Array<{
        id: string;
        title: string;
        content: string | null;
        timestamp: number;
        pinned: boolean;
        labels: string[] | null;
        archived: boolean;
        encrypted: boolean;
        encryption_version: string | null;
      }> = [];

      for (let i = 0; i < idsToFetch.length; i += CONTENT_BATCH_SIZE) {
        const batchIds = idsToFetch.slice(i, i + CONTENT_BATCH_SIZE);
        const { data: batch, error } = await supabase
          .from('notes')
          .select('id,title,content,timestamp,pinned,labels,archived,encrypted,encryption_version')
          .eq('user_id', userId)
          .in('id', batchIds);

        if (error) {
          result.error = error.message;
          return result;
        }

        if (batch) changedRemoteData.push(...batch);
      }

      // Build a map of fully-fetched notes for quick lookup
      const changedMap = new Map(changedRemoteData.map((r) => [r.id, r]));

      const remoteIds = new Set(allRemoteMeta.map((r) => r.id));

      const conflictsToLog: Array<{
        noteId: string;
        resolution: ConflictResolution;
        local: LocalNote;
        remote: Omit<LocalNote, 'synced_at'>;
      }> = [];

      const now = Date.now();

      await db.transaction('rw', db.notes, async () => {
        for (const meta of allRemoteMeta) {
          const fullRow = changedMap.get(meta.id);

          // If this note wasn't fetched in Phase 2, it hasn't changed
          if (!fullRow) continue;

          // Re-read here: localMap was built before the content fetch and
          // misses edits made while that request was pending.
          const local = await db.notes.get(meta.id);

          const remote: Omit<LocalNote, 'synced_at'> = {
            id: fullRow.id,
            user_id: userId,
            title: fullRow.title,
            content: fullRow.content ?? '',
            timestamp: fullRow.timestamp,
            pinned: !!fullRow.pinned,
            labels: fullRow.labels || [],
            archived: !!fullRow.archived,
            encrypted: !!fullRow.encrypted,
          };

          if (!local) {
            await db.notes.put({ ...remote, synced_at: now });
            result.inserted++;
          } else if (detectConflict(local, remote)) {
            const { note: resolved, resolution } = resolveConflict(local, remote);
            await db.notes.put(resolved);
            conflictsToLog.push({ noteId: fullRow.id, resolution, local, remote });
            result.conflicts++;
            result.updated++;
          } else {
            if (remote.timestamp >= local.timestamp) {
              await db.notes.put({ ...remote, synced_at: now });
              result.updated++;
            }
          }
        }
      });

      for (const c of conflictsToLog) {
        logConflict(c.noteId, userId, c.resolution, c.local, c.remote).catch((err) => {
          if (import.meta.env.DEV) console.log('[WARN]', '[SyncManager] logConflict ignored:', err);
        });
      }

      // Delete local notes that no longer exist on the server, but only if:
      //  1. The note is missing from the remote dataset (deleted on another device)
      //  2. It was previously synced (synced_at > 0) — notes with synced_at === 0
      //     were created offline and haven't been pushed yet; deleting them would lose data
      //  3. It has no pending queue operations (it's not waiting to be pushed)
      const pendingNoteIds = new Set(
        (await db.sync_queue.where('user_id').equals(userId).toArray())
          .map((item) => item.note_id)
      );

      for (const local of localNotes) {
        if (
          !remoteIds.has(local.id) &&
          local.synced_at > 0 &&
          !pendingNoteIds.has(local.id)
        ) {
          await db.notes.delete(local.id);
          result.deleted++;
        }
      }

      result.success = true;

      if (import.meta.env.DEV) {
         
        console.log('[SyncManager] Pull Result:', {
          ...result,
          scanned: allRemoteMeta.length,
          fetched: changedRemoteData.length,
          skipped: allRemoteMeta.length - idsToFetch.length,
        });
      }

      return result;
    } catch (err) {
      result.error = err instanceof Error ? err.message : 'Unknown error';
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[SyncManager] Error pulling:', err);
      }
      return result;
    }
  }

  // ──────────────────────────────────────────────────────────────────────────
  // ── 4. Scheduler & Triggers ───────────────────────────────────────────────
  // ──────────────────────────────────────────────────────────────────────────

  startScheduler(options: SyncSchedulerOptions): void {
    // Reset the destroyed flag so the scheduler can restart after a
    // previous stopScheduler() call (e.g., React effect cleanup on
    // unmount followed by remount on navigation back).
    this.isDestroyed = false;

    // Clean up any existing interval/listener to prevent duplicates
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    this.intervalMs = options.intervalMs ?? DEFAULT_INTERVAL;
    this.staleThresholdMs = options.staleThresholdMs ?? DEFAULT_STALE_THRESHOLD;
    this.onSyncCallback = options.onSync;

    this.intervalId = setInterval(() => {
      this.triggerScheduledSync('periodic');
    }, this.intervalMs);

    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    if (import.meta.env.DEV) {
       
      console.log(`[SyncManager] Scheduler Started: interval=${this.intervalMs}ms, stale=${this.staleThresholdMs}ms`);
    }
  }

  stopScheduler(): void {
    this.isDestroyed = true;

    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    if (import.meta.env.DEV) {
       
      console.log('[SyncManager] Scheduler Stopped');
    }
  }

  markSynced(): void {
    this.lastSyncAt = Date.now();
  }

  private getTimeSinceLastSync(): number {
    return this.lastSyncAt === 0
      ? Infinity
      : Date.now() - this.lastSyncAt;
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) return;

    if (this.getTimeSinceLastSync() > this.staleThresholdMs) {
      this.triggerScheduledSync('visibility');
    }
  };

  private async triggerScheduledSync(trigger: 'periodic' | 'visibility'): Promise<void> {
    if (this.isSyncing || this.isDestroyed || !navigator.onLine) return;

    this.isSyncing = true;
    try {
      if (import.meta.env.DEV) {
         
        console.log(`[SyncManager] Scheduled sync triggered by: ${trigger}`);
      }
      if (this.onSyncCallback) {
        await this.onSyncCallback();
      }
      this.markSynced();
    } catch (err) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]",'[SyncManager] Sync error:', err);
      }
    } finally {
      this.isSyncing = false;
    }
  }
}

// Export singleton instance
export const syncManager = new SyncManager();
