/**
 * Dexie (IndexedDB) database for Satset PWA offline support.
 *
 * Tables:
 *  - notes        : persistent local copy of the user's Supabase notes.
 *                   Fields mirror the Supabase `notes` table.
 *                   title + content are stored ENCRYPTED (same ciphertext as
 *                   Supabase) — plaintext is never written to IndexedDB.
 *  - sync_queue   : pending operations (create / update / delete) to be
 *                   replayed against Supabase once the device is online again.
 *  - conflict_log : audit trail of detected conflicts and their resolutions.
 *
 * Version history:
 *  v1 (Fase 2): notes + sync_queue
 *  v2 (Fase 3): + conflict_log for conflict detection & resolution audit
 */

import Dexie, { type Table } from 'dexie';

// ── Local note record ────────────────────────────────────────────────────────
/**
 * Mirrors the Supabase `notes` table row.
 * title + content hold AES-GCM ciphertext when encrypted === true;
 * plaintext otherwise (notes created before E2EE was enabled).
 */
export interface LocalNote {
  /** UUID — primary key, identical to the Supabase row id */
  id: string;
  user_id: string;
  /** AES-GCM ciphertext (base64) or plaintext */
  title: string;
  /** AES-GCM ciphertext (base64) or plaintext */
  content: string;
  contentLoaded?: boolean;
  /** Unix epoch ms — Last-Write-Wins version field */
  timestamp: number;
  pinned: boolean;
  labels: string[];
  archived: boolean;
  /** true = title/content are ciphertext; false = plaintext */
  encrypted: boolean;
  /** Unix epoch ms of the last confirmed Supabase sync for this row */
  synced_at: number;
}


// ── Sync queue item ──────────────────────────────────────────────────────────
export type SyncOperation = 'create' | 'update' | 'delete';

export interface SyncQueueItem {
  /** Auto-increment primary key */
  id?: number;
  operation: SyncOperation;
  note_id: string;
  user_id: string;
  /** Fields to upsert — ignored for delete operations */
  payload: Partial<Omit<LocalNote, 'synced_at'>>;
  /** Unix epoch ms — when this item was enqueued */
  created_at: number;
  /** Incremented on each failed Supabase attempt; reset to 0 when the note is enqueued again */
  retries: number;
  /**
   * Unix epoch ms when the item reached MAX_RETRIES. The item is kept and
   * counted as pending but not retried until the note is enqueued again.
   */
  failed_at?: number;
}

// ── Conflict log entry (Fase 3) ───────────────────────────────────────────
export type ConflictResolution = 'local-wins' | 'remote-wins' | 'merged';

/**
 * Audit trail entry created whenever a sync detects that a note was
 * modified both locally and remotely.
 *
 * Snapshots record the state of each side BEFORE resolution, so the
 * developer (or a future conflict-review UI) can inspect what happened.
 */
export interface ConflictLogEntry {
  /** Auto-increment PK */
  id?: number;
  note_id: string;
  user_id: string;
  /** How the conflict was resolved */
  resolved_by: ConflictResolution;
  /** Local version's timestamp at time of conflict */
  local_timestamp: number;
  /** Remote version's timestamp at time of conflict */
  remote_timestamp: number;
  /** Snapshot of the local note fields before resolution */
  local_snapshot: Partial<LocalNote>;
  /** Snapshot of the remote note fields before resolution */
  remote_snapshot: Partial<LocalNote>;
  /** When the conflict was detected and resolved */
  created_at: number;
}

// ── Database class ────────────────────────────────────────────────────────────
class SatsetDB extends Dexie {
  notes!: Table<LocalNote>;
  sync_queue!: Table<SyncQueueItem>;
  conflict_log!: Table<ConflictLogEntry>;

  constructor() {
    super('satset-v2');

    // v1: Fase 2 — notes + sync queue
    this.version(1).stores({
      notes: '&id, user_id, [user_id+timestamp], archived, pinned',
      sync_queue: '++id, note_id, user_id, operation, created_at',
    });

    // v2: Fase 3 — add conflict audit log
    this.version(2).stores({
      notes: '&id, user_id, [user_id+timestamp], archived, pinned',
      sync_queue: '++id, note_id, user_id, operation, created_at',
      conflict_log: '++id, note_id, user_id, resolved_by, created_at',
    });
  }
}

export const db = new SatsetDB();
