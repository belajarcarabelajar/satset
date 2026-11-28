/**
 * offlineCleanup.ts
 *
 * Logout helpers. `prepareLogout` tries to push the sync queue and reports
 * what is still pending; `clearAllLocalUserData` removes every local copy of
 * the user's data from the device.
 *
 * Usage (in logout handler):
 *   import { prepareLogout, clearAllLocalUserData } from '@/lib/offlineCleanup';
 *
 *   const handleLogout = async () => {
 *     const { pending } = await prepareLogout(user.id);
 *     // ask the user to confirm when pending > 0
 *     await clearAllLocalUserData(user.id, queryClient);
 *     await signOut();
 *   };
 */

import type { QueryClient } from '@tanstack/react-query';
import { db, type LocalNote } from '@/lib/db';
import { clearConflictLog } from '@/lib/conflictResolver';
import { clearNotesCache } from '@/lib/notesCache';
import { clearAllDrafts } from '@/lib/noteDraftStorage';
import { syncManager } from '@/lib/syncManager';
import { OFFLINE_QUERY_CACHE_KEY } from '@/lib/queryClient';
import { SALT_CACHE_PREFIX } from '@/hooks/useEncryption';
import { deviceKeyStore, type KeyStore } from '@/hooks/useE2ee';
import { supabase } from '@/integrations/supabase/client';
import { encryptV3, isV3 } from '@/lib/e2ee/keys';
import { isEncrypted } from '@/lib/encryption';
import { AI_CONSENT_KEY, AI_PHOTO_CONSENT_KEY } from '@/utils/aiContentUtils';

// Matches the pre-fix key cache that useEncryption.clearKey still removes.
const LEGACY_KEY_CACHE_PREFIX = 'enc_key_cache_';

const notV3 = (value: string | null | undefined): value is string => !!value && !isV3(value);

async function loadDeviceKey(userId: string, keyStore: KeyStore): Promise<{ dek: CryptoKey; keyId: string } | null> {
  try {
    const dek = await keyStore.get(userId);
    if (!dek) return null;
    const { data, error } = await supabase.from('user_keys').select('key_id').eq('user_id', userId).maybeSingle();
    const keyId = (data as { key_id?: string } | null)?.key_id;
    return error || !keyId ? null : { dek, keyId };
  } catch {
    return null;
  }
}

/**
 * The push uploads the Dexie note row, so every queued note whose title or content is not v3
 * is either encrypted to v3 with the device DEK first, or parked with `failed_at` (which the
 * push skips) so it is never sent. Legacy v1/v2 ciphertext is always parked: without the
 * legacy keys, wrapping it in v3 would store unreadable ciphertext as the note text.
 */
async function sealQueuedNotes(userId: string, keyStore: KeyStore): Promise<void> {
  const queue = await syncManager.getPendingQueue(userId);
  const unsafe: Array<{ itemId: number; note: LocalNote }> = [];
  for (const item of queue) {
    if (item.id === undefined || item.operation === 'delete' || item.failed_at !== undefined) continue;
    const note = await db.notes.get(item.note_id);
    if (note && (notV3(note.title) || notV3(note.content))) unsafe.push({ itemId: item.id, note });
  }
  if (unsafe.length === 0) return;

  const key = await loadDeviceKey(userId, keyStore);
  for (const { itemId, note } of unsafe) {
    const legacy = [note.title, note.content].some((value) => notV3(value) && isEncrypted(value));
    if (key && !legacy) {
      try {
        const seal = async (value: string) => (notV3(value) ? encryptV3(value, key.dek, key.keyId) : value);
        await db.notes.put({ ...note, title: await seal(note.title), content: await seal(note.content), encrypted: true });
        continue;
      } catch (error: unknown) {
        // The error name only: a Dexie or WebCrypto error could carry note data.
        if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] encrypt before logout failed:', error instanceof Error ? error.name : typeof error);
      }
    }
    await db.sync_queue.update(itemId, { failed_at: Date.now() });
  }
}

/**
 * Try to push the sync queue, then report how many changes are still
 * pending. Deletes nothing, so the caller can still cancel the logout.
 * A queued note that cannot be sent as v3 stays in the queue, unsent, and
 * counts as pending.
 *
 * `pending` is -1 when the queue cannot be read, meaning the sync status
 * is unknown.
 */
export async function prepareLogout(
  userId: string,
  keyStore: KeyStore = deviceKeyStore,
): Promise<{ pending: number }> {
  // Offline, every push fails and spends one of the item's retries.
  if (navigator.onLine !== false) {
    try {
      await sealQueuedNotes(userId, keyStore);
      await syncManager.pushLocalDifferences(userId);
    } catch (error: unknown) {
      if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] push before logout failed:', error);
    }
  }
  try {
    return { pending: await syncManager.getPendingCount(userId) };
  } catch (error: unknown) {
    if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] pending count unavailable:', error);
    return { pending: -1 };
  }
}

/**
 * Remove all local data for a user:
 *  - IndexedDB notes, sync queue, and conflict log
 *  - The Fase B DEK in the IndexedDB key store
 *  - In-memory notes cache
 *  - Note drafts in localStorage
 *  - The React Query client and its persisted offline cache
 *  - The cached salt and legacy key cache in sessionStorage
 *  - The AI consent, so the next account on a shared device is asked again
 *
 * Each step is isolated so a failure in one doesn't prevent the others.
 * The `satset-session` entry is removed by `signOut()`, not here.
 */
export async function clearAllLocalUserData(userId: string, queryClient: QueryClient): Promise<void> {
  const operations = [
    db.notes
      .where('user_id')
      .equals(userId)
      .delete()
      .catch((error: unknown) => {
        if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] clear notes ignored:', error);
      }),

    db.sync_queue
      .where('user_id')
      .equals(userId)
      .delete()
      .catch((error: unknown) => {
        if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] clear queue ignored:', error);
      }),

    clearConflictLog(userId).catch((error: unknown) => {
      if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] clear log ignored:', error);
    }),

    deviceKeyStore.clear(userId).catch((error: unknown) => {
      if (import.meta.env.DEV) console.log('[WARN]', '[OfflineCleanup] clear DEK ignored:', error);
    }),
  ];

  await Promise.all(operations);

  try {
    clearNotesCache(userId);
  } catch {
    // Non-critical
  }

  clearAllDrafts();

  // Clear the client before the persisted copy, so a throttled persister
  // write cannot store the old cache again after it was removed.
  queryClient.clear();

  try {
    localStorage.removeItem(OFFLINE_QUERY_CACHE_KEY);
    localStorage.removeItem(AI_CONSENT_KEY);
    localStorage.removeItem(AI_PHOTO_CONSENT_KEY);
    // ForumSearch stores recent queries under a global key, not per user.
    localStorage.removeItem('forum_recent_searches');
  } catch {
    // Storage may be unavailable
  }

  try {
    sessionStorage.removeItem(`${SALT_CACHE_PREFIX}${userId}`);
    sessionStorage.removeItem(`${LEGACY_KEY_CACHE_PREFIX}${userId}`);
  } catch {
    // Storage may be unavailable
  }

  if (import.meta.env.DEV) {
    console.log('[OfflineCleanup] All local data cleared for user:', userId);
  }
}
