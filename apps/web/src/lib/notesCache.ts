/**
 * Notes Cache: in-memory cache of decrypted notes for the current page load
 *
 * Cache coordination strategy:
 * - Layer 1: In-memory Map (useNotesFetcher.ts): decrypted note content, 5-min TTL
 * - Layer 2: In-memory Map (this file): decrypted note list, 30-min TTL
 * - Layer 3: localStorage (useNotes.ts): demo mode only, independent
 *
 * Decrypted notes never go to browser storage, so a reload starts empty and
 * refetches from the server. Older versions kept Layer 2 in sessionStorage;
 * their keys are removed when this module loads and on clearNotesCache.
 *
 * On mutation (create/update/delete):
 *   - useNotesMutator invalidates both Layer 1 (removeCachedDecryption) and Layer 2 (notesCache)
 *   - Layer 3 is independent (demo mode has its own state)
 *
 * On fetch:
 *   - Layer 1 is checked first (fast, in-memory)
 *   - Layer 2 is checked when all notes have been loaded (loadAllNotes)
 *   - Server (Supabase) is the source of truth
 */
import type { Note } from "@/hooks/useNotes";

const LEGACY_CACHE_KEY_PREFIX = "notes_cache_";
const LEGACY_ALL_LOADED_KEY_PREFIX = "notes_all_loaded_";
const LEGACY_CACHE_TIMESTAMP_KEY_PREFIX = "notes_cache_ts_";
const SESSION_CACHE_TTL = 30 * 60 * 1000;

interface CacheEntry {
  notes: Note[] | null;
  timestamp: number;
  allLoaded: boolean;
}

const cache = new Map<string, CacheEntry>();

const removeLegacyKeys = (matches: (key: string) => boolean): void => {
  try {
    if (typeof sessionStorage === "undefined") return;
    const stale: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key !== null && matches(key)) stale.push(key);
    }
    stale.forEach((key) => sessionStorage.removeItem(key));
  } catch {
    // Storage access can throw (blocked storage, sandboxed frames); cleanup is best effort.
  }
};

removeLegacyKeys(
  (key) => key.startsWith(LEGACY_CACHE_KEY_PREFIX) || key.startsWith(LEGACY_ALL_LOADED_KEY_PREFIX),
);

export const isAllNotesLoaded = (userId: string): boolean => {
  return cache.get(userId)?.allLoaded === true;
};

export const setAllNotesLoaded = (userId: string, loaded: boolean): void => {
  const entry = cache.get(userId);
  if (entry) {
    entry.allLoaded = loaded;
  } else if (loaded) {
    cache.set(userId, { notes: null, timestamp: 0, allLoaded: true });
  }
};

export const getCachedNotes = (userId: string): Note[] | null => {
  const entry = cache.get(userId);
  if (!entry?.notes) return null;

  if (Date.now() - entry.timestamp > SESSION_CACHE_TTL) {
    clearNotesCache(userId);
    return null;
  }

  return [...entry.notes];
};

export const setCachedNotes = (userId: string, notes: Note[]): void => {
  const entry = cache.get(userId);
  cache.set(userId, {
    notes: [...notes],
    timestamp: Date.now(),
    allLoaded: entry?.allLoaded ?? false,
  });
};

export const clearNotesCache = (userId: string): void => {
  cache.delete(userId);
  const legacyKeys = new Set([
    `${LEGACY_CACHE_KEY_PREFIX}${userId}`,
    `${LEGACY_CACHE_TIMESTAMP_KEY_PREFIX}${userId}`,
    `${LEGACY_ALL_LOADED_KEY_PREFIX}${userId}`,
  ]);
  removeLegacyKeys((key) => legacyKeys.has(key));
};

export const updateCachedNote = (userId: string, noteId: string, updates: Partial<Note>): void => {
  const notes = getCachedNotes(userId);
  if (!notes) return;

  const updatedNotes = notes.map(note =>
    note.id === noteId ? { ...note, ...updates } : note
  );
  setCachedNotes(userId, updatedNotes);
};

export const addNoteToCache = (userId: string, note: Note): void => {
  const notes = getCachedNotes(userId);
  if (!notes) return;

  const updatedNotes = [note, ...notes];
  setCachedNotes(userId, updatedNotes);
};

export const removeNoteFromCache = (userId: string, noteId: string): void => {
  const notes = getCachedNotes(userId);
  if (!notes) return;

  const updatedNotes = notes.filter(note => note.id !== noteId);
  setCachedNotes(userId, updatedNotes);
};
