/**
 * conflictResolver.ts
 *
 * Handles conflict detection and resolution when local and remote
 * versions of a note diverge during sync.
 *
 * Strategy: Last-Write-Wins (LWW) with conflict logging.
 *
 * When sync-pull detects that a note exists both locally and remotely
 * with DIFFERENT timestamps AND different content, a conflict is
 * recorded in the conflict_log table for debugging/audit.
 *
 * Resolution rules:
 *  1. remote.timestamp > local.timestamp  → remote wins (normal case)
 *  2. local.timestamp  > remote.timestamp → local wins  (offline edit)
 *  3. timestamps equal, content differs   → remote wins  (server authority)
 *
 * Field-level strategy:
 *  - title/content : the winning side's values are used entirely
 *  - pinned/archived : the most recently modified value wins
 *  - labels : union merge (combine both sets, deduplicate)
 *  - encrypted : trust the remote value (server is source of truth for E2EE state)
 */

import { db } from '@/lib/db';
import type { LocalNote, ConflictResolution, ConflictLogEntry } from '@/lib/db';

// ── Types ─────────────────────────────────────────────────────────────────────

/** Result of resolving a conflict between local and remote versions. */
export interface ResolvedNote {
  /** The merged/winning note to be stored in IndexedDB */
  note: LocalNote;
  /** How the conflict was resolved */
  resolution: ConflictResolution;
  /** Whether an actual content conflict was detected (not just timestamp diff) */
  hadContentConflict: boolean;
}

// ── Detection ─────────────────────────────────────────────────────────────────

/**
 * Detect whether two versions of a note are in conflict.
 *
 * A conflict exists when:
 *  - The local note was modified after its last sync (local.timestamp > local.synced_at)
 *  - AND the remote version has a different timestamp
 *  - AND at least one content field differs (title or content)
 *
 * If timestamps differ but content is identical, there's no real conflict
 * (e.g., only metadata like pinned/archived changed on one side).
 */
export function detectConflict(
  local: LocalNote,
  remote: Omit<LocalNote, 'synced_at'>
): boolean {
  // Same timestamp = same version, no conflict
  if (local.timestamp === remote.timestamp) return false;

  // Local was never modified after last sync — it's just a stale copy
  if (local.synced_at >= local.timestamp) return false;

  // Both sides were modified: check if content actually differs
  const titleDiffers = local.title !== remote.title;
  const contentDiffers = local.content !== remote.content;

  return titleDiffers || contentDiffers;
}

// ── Resolution ────────────────────────────────────────────────────────────────

/**
 * Resolve a conflict between local and remote versions of a note.
 *
 * Uses LWW with field-level awareness:
 *  - title/content  : winner takes all
 *  - labels         : union merge (keep labels from both sides)
 *  - pinned/archived: most recent value wins
 *  - encrypted      : trust remote (server authority)
 */
export function resolveConflict(
  local: LocalNote,
  remote: Omit<LocalNote, 'synced_at'>
): ResolvedNote {
  const hadContentConflict = detectConflict(local, remote);

  // Determine winner based on timestamp
  let resolution: ConflictResolution;
  let winnerTitle: string;
  let winnerContent: string;

  if (local.timestamp > remote.timestamp) {
    resolution = 'local-wins';
    winnerTitle = local.title;
    winnerContent = local.content;
  } else {
    // remote.timestamp >= local.timestamp → remote wins (including equal)
    resolution = 'remote-wins';
    winnerTitle = remote.title;
    winnerContent = remote.content;
  }

  // Labels: union merge — combine unique labels from both sides
  const mergedLabels = Array.from(
    new Set([...(local.labels || []), ...(remote.labels || [])])
  );

  // Boolean flags: use the version with the later timestamp
  const flagSource =
    local.timestamp >= remote.timestamp ? local : remote;

  const newerTimestamp = Math.max(local.timestamp, remote.timestamp);

  const merged: LocalNote = {
    id: local.id,
    user_id: local.user_id,
    title: winnerTitle,
    content: winnerContent,
    timestamp: newerTimestamp,
    pinned: flagSource.pinned,
    archived: flagSource.archived,
    labels: mergedLabels,
    encrypted: remote.encrypted, // trust remote E2EE state
    synced_at: Date.now(),
  };

  // If both sides contributed unique labels beyond what either had alone,
  // upgrade the resolution to 'merged' to indicate both sides' data was kept.
  // This only applies when there was a real content conflict — otherwise it's
  // just a normal one-sided label addition during a metadata-only sync.
  if (
    hadContentConflict &&
    mergedLabels.length > Math.max(local.labels?.length || 0, remote.labels?.length || 0)
  ) {
    resolution = 'merged';
  }

  return { note: merged, resolution, hadContentConflict };
}

// ── Logging ──────────────────────────────────────────────────────────────────

/** Maximum number of conflict log entries to keep per user. */
const MAX_LOG_ENTRIES = 100;

/**
 * Record a conflict in the conflict_log table.
 *
 * This is an audit trail for debugging sync issues. Entries can be
 * inspected in DevTools → Application → IndexedDB → satset-v2 → conflict_log.
 *
 * Automatically prunes entries beyond MAX_LOG_ENTRIES per user.
 */
export async function logConflict(
  noteId: string,
  userId: string,
  resolution: ConflictResolution,
  local: LocalNote,
  remote: Omit<LocalNote, 'synced_at'>
): Promise<void> {
  try {
    await db.conflict_log.add({
      note_id: noteId,
      user_id: userId,
      resolved_by: resolution,
      local_timestamp: local.timestamp,
      remote_timestamp: remote.timestamp,
      local_snapshot: {
        title: local.title,
        content: local.content,
        timestamp: local.timestamp,
        pinned: local.pinned,
        labels: local.labels,
        archived: local.archived,
      },
      remote_snapshot: {
        title: remote.title,
        content: remote.content,
        timestamp: remote.timestamp,
        pinned: remote.pinned,
        labels: remote.labels,
        archived: remote.archived,
      },
      created_at: Date.now(),
    });

    // Prune oldest entries to keep IndexedDB size bounded.
    // Uses FIFO order (sorted by created_at ascending) to remove
    // the oldest conflicts first, preserving the most recent ones.
    const allEntries = await db.conflict_log
      .where('user_id')
      .equals(userId)
      .sortBy('created_at');

    if (allEntries.length > MAX_LOG_ENTRIES) {
      const toDelete = allEntries.slice(0, allEntries.length - MAX_LOG_ENTRIES);
      await db.conflict_log.bulkDelete(
        toDelete.map((e) => e.id!).filter(Boolean)
      );
    }
  } catch {
    // Non-critical: silently ignore if IndexedDB is unavailable
  }
}

// ── Query helpers ─────────────────────────────────────────────────────────────

/**
 * Get recent conflict log entries for debugging.
 * Returns the last `limit` entries for a user, newest first.
 */
export async function getConflictLog(
  userId: string,
  limit: number = 20
): Promise<ConflictLogEntry[]> {
  const entries = await db.conflict_log
    .where('user_id')
    .equals(userId)
    .reverse()
    .sortBy('created_at');

  return entries.slice(0, limit);
}

/**
 * Clear all conflict log entries for a user.
 * Call alongside clearLocalData() on logout.
 */
export async function clearConflictLog(userId: string): Promise<void> {
  await db.conflict_log.where('user_id').equals(userId).delete();
}
