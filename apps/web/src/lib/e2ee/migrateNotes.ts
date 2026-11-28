/**
 * On-device migration of legacy notes (plaintext, v1, v2, rows without encryption_version)
 * to v3 under the user's DEK. Runs before e2ee_complete_migration, which only accepts notes
 * whose fields are v3, empty, or marked 'unreadable'.
 */
import type { LocalNote, SyncQueueItem } from '../db';
import { decryptText } from '../encryption';
import { encryptV3, isV3 } from './keys';

export interface LegacyServerNote {
  id: string;
  title: string;
  content: string | null;
  encrypted: boolean | number;
  encryption_version: string | null;
}

/**
 * 'v3': title and content are v3 (or empty).
 * 'unreadable': no legacy key opened the note; title and content are the original values, unchanged.
 */
export interface MigratedNote {
  id: string;
  title: string;
  content: string;
  encrypted: true;
  encryption_version: 'v3' | 'unreadable';
  /** The values as listed, so the save can skip a row that another write changed meanwhile. */
  originalTitle: string;
  originalContent: string | null;
}

/**
 * Must page over ALL of the user's notes in a stable order, without filtering by version:
 * paging is by offset, so a filtered list would shift under the rows this runner rewrites.
 * The runner stops at an empty page or once `total` notes have been seen.
 */
export type ListNotesPage = (page: { offset: number; limit: number }) => Promise<{
  notes: LegacyServerNote[];
  total: number;
}>;

export type SaveNote = (note: MigratedNote) => Promise<void>;

/** Unsynced Dexie notes and sync_queue items, which would otherwise reach the v3 guard as legacy writes. */
export interface LocalMigrationStore {
  listUnsynced(): Promise<LocalNote[]>;
  saveLocal(note: LocalNote): Promise<void>;
  listQueue(): Promise<SyncQueueItem[]>;
  saveQueueItem(item: SyncQueueItem): Promise<void>;
  /** Whether the local note with this id belongs to the user; drafts are sealed only for these. Absent: none are. */
  ownsNote?(noteId: string): Promise<boolean>;
}

export interface MigrateNotesOptions {
  list: ListNotesPage;
  save: SaveNote;
  legacyKeyring: Record<string, CryptoKey>;
  dek: CryptoKey;
  keyId: string;
  local: LocalMigrationStore;
  batchSize?: number;
  onProgress?: (done: number, total: number) => void;
  /** Wait before every server request except the first of the run. Default 200 ms: at most 50 per 10 s. */
  paceMs?: number;
  /** Wait before retrying a failed server request. Default 11 s: longer than the zone's 10 s rate-limit block. */
  retryDelayMs?: number;
  /** Tries per server request, the first included. Default 3. */
  attempts?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface MigrateNotesResult {
  migrated: number;
  /** Note ids no legacy key could open; their ciphertext is never overwritten. */
  unreadable: string[];
  skipped: number;
  localMigrated: number;
  /** Note ids whose write still failed after every retry; safe to run the migration again. */
  failed: string[];
}

const needsMigration = (value: string | null | undefined): value is string => !!value && !isV3(value);

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const logFailure = (error: unknown): void => {
  if (import.meta.env.DEV) {
    console.log('[WARN]', '[E2EE] migration request failed:', error instanceof Error ? error.message : 'unknown');
  }
};

/** Local Dexie writes: one immediate retry, since a local failure is not rate limiting. */
const writeWithRetry = async (write: () => Promise<void>): Promise<boolean> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await write();
      return true;
    } catch (error: unknown) {
      logFailure(error);
    }
  }
  return false;
};

export const migrateNotes = async ({
  list,
  save,
  legacyKeyring,
  dek,
  keyId,
  local,
  batchSize = 50,
  onProgress,
  paceMs = 200,
  retryDelayMs = 11_000,
  attempts = 3,
  sleep = defaultSleep,
}: MigrateNotesOptions): Promise<MigrateNotesResult> => {
  if (!Number.isInteger(batchSize) || batchSize < 1) {
    throw new Error('batchSize must be a positive integer');
  }

  const result = { migrated: 0, skipped: 0, localMigrated: 0 };
  const unreadable = new Set<string>();
  const failed = new Set<string>();

  // The zone blocks an IP for 10 s (HTTP 429) after 100 /api requests in 10 s; an unpaced run
  // trips it every ~100 notes, and an immediate retry lands inside the block.
  let firstRequest = true;
  const serverRequest = async <T>(request: () => Promise<T>): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      if (attempt > 1) await sleep(retryDelayMs);
      else if (!firstRequest) await sleep(paceMs);
      firstRequest = false;
      try {
        return await request();
      } catch (error: unknown) {
        logFailure(error);
        if (attempt >= attempts) throw error;
      }
    }
  };

  const saveToServer = async (note: MigratedNote): Promise<boolean> => {
    try {
      await serverRequest(() => save(note));
      return true;
    } catch {
      return false;
    }
  };

  // Decides by the value itself, not the encrypted flag: rows flagged plaintext can hold
  // v1/v2 ciphertext, and decryptText returns non-legacy text unchanged. Throws when no key opens it.
  const toV3 = async <T extends string | null | undefined>(value: T): Promise<T | string> =>
    needsMigration(value) ? encryptV3(await decryptText(value, legacyKeyring), dek, keyId) : value;

  const migrateServerNote = async (note: LegacyServerNote): Promise<void> => {
    const content = note.content ?? '';
    if (!needsMigration(note.title) && !needsMigration(content)) {
      result.skipped++;
      return;
    }

    const originals = { originalTitle: note.title, originalContent: note.content };
    let migrated: MigratedNote;
    try {
      migrated = {
        id: note.id,
        title: await toV3(note.title),
        content: await toV3(content),
        encrypted: true,
        encryption_version: 'v3',
        ...originals,
      };
    } catch {
      unreadable.add(note.id);
      if (note.encryption_version === 'unreadable') return;
      const marker: MigratedNote = {
        id: note.id,
        title: note.title,
        content,
        encrypted: true,
        encryption_version: 'unreadable',
        ...originals,
      };
      if (!(await saveToServer(marker))) failed.add(note.id);
      return;
    }

    if (await saveToServer(migrated)) {
      result.migrated++;
    } else {
      failed.add(note.id);
    }
  };

  let done = 0;
  for (;;) {
    const page = await serverRequest(() => list({ offset: done, limit: batchSize }));
    if (page.notes.length === 0) break;
    for (const note of page.notes) {
      await migrateServerNote(note);
    }
    done += page.notes.length;
    onProgress?.(done, page.total);
    if (done >= page.total) break;
  }

  for (const note of await local.listUnsynced()) {
    if (!needsMigration(note.title) && !needsMigration(note.content)) continue;
    let next: LocalNote;
    try {
      next = { ...note, title: await toV3(note.title), content: await toV3(note.content), encrypted: true };
    } catch {
      unreadable.add(note.id);
      continue;
    }
    if (await writeWithRetry(() => local.saveLocal(next))) {
      result.localMigrated++;
    } else {
      failed.add(note.id);
    }
  }

  for (const item of await local.listQueue()) {
    if (item.operation === 'delete') continue;
    const { title, content } = item.payload;
    if (!needsMigration(title) && !needsMigration(content)) continue;
    let next: SyncQueueItem;
    try {
      const payload = { ...item.payload, encrypted: true };
      if (title !== undefined) payload.title = await toV3(title);
      if (content !== undefined) payload.content = await toV3(content);
      next = { ...item, payload };
    } catch {
      unreadable.add(item.note_id);
      continue;
    }
    if (await writeWithRetry(() => local.saveQueueItem(next))) {
      result.localMigrated++;
    } else {
      failed.add(item.note_id);
    }
  }

  return { ...result, unreadable: [...unreadable], failed: [...failed] };
};
