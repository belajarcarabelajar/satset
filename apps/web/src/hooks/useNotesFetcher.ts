import { useState, useEffect, useCallback, useRef } from 'react';
import { notesApi } from '@/api/notesApi';
import type { Note } from '@/hooks/useNotes';
import { decryptText, isEncrypted, isKeyValid } from '@/lib/encryption';
import { decryptV3, isV3 } from '@/lib/e2ee/keys';
import { notesSearchCache } from '@/lib/searchCache';
import {
  isAllNotesLoaded,
  setAllNotesLoaded,
  getCachedNotes,
  setCachedNotes,
  clearNotesCache,
} from '@/lib/notesCache';
import { syncManager } from '@/lib/syncManager';
import type { User } from '@supabase/supabase-js';
import type { EncryptionConfig } from '@/types/encryption';

interface RawNoteRow {
  id: string;
  title: string;
  content?: string | null;
  contentLoaded?: boolean;
  timestamp: number;
  pinned: boolean;
  labels: string[];
  archived: boolean;
  encrypted: boolean;
}

const PAGINATION_LIMIT = 20;
export const UNREADABLE_MARKER = '[Unreadable]';

/**
 * In-memory decryption cache (Layer 1).
 *
 * Stores decrypted title/content for recently accessed notes to avoid
 * redundant AES-GCM decrypt operations on every re-render.
 * Entries expire after DECRYPT_CACHE_TTL to limit stale data exposure.
 */
const decryptedNotesCache = new Map<string, { title: string; content: string; timestamp: number }>();
const DECRYPT_CACHE_TTL = 5 * 60 * 1000; // 5 minutes — balance memory vs. decrypt cost

export const getCachedDecryption = (noteId: string): { title: string; content: string } | null => {
  const cached = decryptedNotesCache.get(noteId);
  if (cached && Date.now() - cached.timestamp < DECRYPT_CACHE_TTL) {
    return { title: cached.title, content: cached.content };
  }
  decryptedNotesCache.delete(noteId);
  return null;
};

export const setCachedDecryption = (noteId: string, title: string, content: string) => {
  decryptedNotesCache.set(noteId, { title, content, timestamp: Date.now() });
};

export const removeCachedDecryption = (noteId: string) => {
  decryptedNotesCache.delete(noteId);
};

const CACHE_DURATION = 60 * 1000;

/**
 * v3 blobs need the DEK; everything else goes through the legacy keyring.
 * The old decryptText returns a v3 blob unchanged, so v3 must be checked first.
 */
const decryptField = async (
  value: string,
  keyring: Record<string, CryptoKey>,
  dek: CryptoKey | null
): Promise<string> => {
  if (isV3(value)) {
    if (!dek) throw new Error('E2EE key is locked');
    return decryptV3(value, dek);
  }
  return decryptText(value, keyring);
};

export async function mapRawNoteToNote(
  row: RawNoteRow,
  encryptionKey: CryptoKey | null,
  keyring: Record<string, CryptoKey>,
  dek: CryptoKey | null = null
): Promise<Note | null> {
  let title = row.title;
  let content = row.content ?? "";
  // Checked apart from the `encrypted` flag: a v3 blob must never reach the UI raw.
  const hasV3 = isV3(row.title) || isV3(row.content ?? "");

  if (row.encrypted || hasV3) {
    const cached = getCachedDecryption(row.id);
    if (cached) {
      title = cached.title;
      content = cached.content;
    } else {
      if (!hasV3 && !isKeyValid(encryptionKey)) return null;

      // Decrypt title and content independently so a content-only failure
      // doesn't discard the entire note (title still useful for sidebar).
      try {
        title = await decryptField(row.title, keyring, dek);
      } catch {
        // Title decryption failed — show as [Unreadable] so the note
        // remains visible in the sidebar instead of disappearing.
        title = UNREADABLE_MARKER;
      }

      try {
        const rawContent = row.content ?? "";
        if (rawContent !== "") {
          content = await decryptField(rawContent, keyring, dek);
        }
        // Cache when both title and content decrypted successfully
        // (not "[Unreadable]") so a later fetch can retry with updated keys.
        if (title !== UNREADABLE_MARKER && content !== UNREADABLE_MARKER) {
          setCachedDecryption(row.id, title, content);
        }
      } catch (err: unknown) {
        // Content decryption failed — show as [Unreadable] so the user
        // knows the note exists but content cannot be read.
        if (import.meta.env.DEV) {
          console.log("[WARN]", `[Fetcher] Content decryption failed for note ${row.id}:`,
            err instanceof Error ? err.message : 'Unknown error');
        }
        content = UNREADABLE_MARKER;
      }
    }
  } else if (isKeyValid(encryptionKey)) {
    // Resilience: encrypted flag is false but content has v1|/v2| format.
    // Attempt decryption so notes with a mismatched flag still display correctly.
    const titleIsEncrypted = isEncrypted(row.title);
    const contentIsEncrypted = isEncrypted(row.content ?? '');

    if (titleIsEncrypted || contentIsEncrypted) {
      try {
        if (titleIsEncrypted) {
          title = await decryptText(row.title, keyring);
        }
      } catch {
        title = UNREADABLE_MARKER;
      }

      try {
        const rawContent = row.content ?? "";
        if (rawContent !== "" && contentIsEncrypted) {
          content = await decryptText(rawContent, keyring);
        }
      } catch {
        content = UNREADABLE_MARKER;
      }
    }
  }

  return {
    ...row,
    id: row.id,
    title,
    content,
    contentLoaded: row.contentLoaded !== undefined ? row.contentLoaded : ('content' in row && row.content !== undefined),
    timestamp: row.timestamp,
    pinned: !!row.pinned,
    labels: row.labels || [],
    archived: !!row.archived,
    encrypted: !!row.encrypted,
  };
}

/** A legacy key or a v3 DEK is enough to load and decrypt notes. */
const canDecrypt = (encryptionKey: CryptoKey | null, dek: CryptoKey | null): boolean =>
  isKeyValid(encryptionKey) || dek !== null;

async function enrichWithLocalContent(userId: string, rows: RawNoteRow[]): Promise<RawNoteRow[]> {
  // Check if there are any rows missing content
  const missingContentIds = rows.filter(r => !('content' in r) || r.content === undefined).map(r => r.id);
  if (missingContentIds.length === 0) return rows;

  try {
    const localNotes = await syncManager.getLocalNotes(userId);
    const localMap = new Map(localNotes.map(n => [n.id, n]));

    return rows.map(row => {
      // If it already has content, leave it
      if (('content' in row) && row.content !== undefined) return row;
      
      const localNote = localMap.get(row.id);
      // ONLY enrich if we have local content AND it's not stale compared to the server!
      // If local is older than server, we leave it empty so lazy-load fetches the fresh content.
      // A seeded placeholder (contentLoaded false) holds '' for a row whose content was never
      // fetched, so it falls through to lazy-load. Rows written before the flag existed lack it.
      if (
        localNote &&
        localNote.contentLoaded !== false &&
        localNote.content !== undefined &&
        localNote.timestamp >= row.timestamp
      ) {
        return { ...row, content: localNote.content, contentLoaded: true };
      }
      return row;
    });
  } catch (err) {
    // eslint-disable-next-line no-console
    if (import.meta.env.DEV) console.warn('Failed to enrich content from IndexedDB', err);
    return rows;
  }
}

/**
 * Whether the IndexedDB copy may replace an empty server note. Only a strictly newer local
 * copy qualifies: an older or equal one would undo a note the user emptied on purpose.
 */
export function shouldRecoverLocal(
  local: { content?: string | null; timestamp: number } | undefined,
  server: { content: string; timestamp: number }
): boolean {
  if (!local || !local.content) return false;
  return server.content === '' && local.timestamp > server.timestamp;
}

/**
 * Applies a lazily fetched note to the copy now in state. `snapshot` is the note as it was
 * when the request started; anything that differs from it was edited locally meanwhile
 * (an edit keeps contentLoaded false, so that flag alone cannot tell).
 */
function mergeFetchedNote(current: Note, snapshot: Note, fetched: Note): Note {
  if (current.content !== snapshot.content) return { ...current, contentLoaded: true };
  if (current.timestamp !== snapshot.timestamp) {
    return { ...current, content: fetched.content, contentLoaded: true };
  }
  return fetched;
}

export async function mapRawNotes(
  userId: string,
  rows: RawNoteRow[],
  encryptionKey: CryptoKey | null,
  keyring: Record<string, CryptoKey>,
  dek: CryptoKey | null = null
): Promise<Note[]> {
  const enrichedRows = await enrichWithLocalContent(userId, rows);
  
  const mapped = await Promise.all(
    enrichedRows.map((row) => mapRawNoteToNote(row, encryptionKey, keyring, dek))
  );
  return mapped.filter((note): note is Note => note !== null);
}

export interface UseNotesFetcherProps {
  user: User | null;
  notes: Note[];
  setNotes: React.Dispatch<React.SetStateAction<Note[]>>;
  encryption: EncryptionConfig;
  setTotalNotesCount: React.Dispatch<React.SetStateAction<number>>;
  activeNoteId: string | null;
  setActiveNoteId: (id: string | null) => void;
  totalNotesCount: number;
}

export function useNotesFetcher({
  user,
  notes,
  setNotes,
  encryption,
  setTotalNotesCount,
  activeNoteId,
  setActiveNoteId,
  totalNotesCount,
}: UseNotesFetcherProps) {
  const { isKeyReady, encryptionKey, keyring } = encryption;
  const dek = encryption.dek ?? null;
  const [loading, setLoading] = useState(true); // START AS TRUE so we don't flash empty state
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const isInitialized = useRef(false);
  const lastFetchTime = useRef<number>(0);
  const currentOffset = useRef<number>(0);
  const isFetching = useRef(false);
  const dynamicLimit = useRef<number>(PAGINATION_LIMIT);
  const pendingActiveNoteIdRef = useRef<string | null>(null);
  const restoredNoteIds = useRef<Set<string>>(new Set());
  const isRefreshing = useRef(false); // Blocks loadMore during refresh to prevent offset desync
  const contentFetchedFor = useRef<Set<string>>(new Set());

  // Periodic cleanup of decryption cache
  useEffect(() => {
    const cleanupInterval = setInterval(() => {
      const now = Date.now();
      let cleanedCount = 0;
      for (const [key, value] of decryptedNotesCache.entries()) {
        if (now - value.timestamp > DECRYPT_CACHE_TTL) {
          decryptedNotesCache.delete(key);
          cleanedCount++;
        }
      }
      if (cleanedCount > 0 && import.meta.env.DEV) {
        console.log(`Cleaned ${cleanedCount} expired decryption cache entries`);
      }
    }, 60 * 1000);
    return () => clearInterval(cleanupInterval);
  }, []);

  // Invalidate stale fetch cache when the tab becomes visible again.
  // Uses requestIdleCallback (with setTimeout fallback) to defer the
  // reset until the browser is idle, preventing a synchronous refetch
  // that could cause UI jank on tab switch.
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && isInitialized.current) {
        const timeSinceLastFetch = Date.now() - lastFetchTime.current;
        if (timeSinceLastFetch > CACHE_DURATION && !isFetching.current) {
          const windowWithIdle = window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };
          if (windowWithIdle.requestIdleCallback) {
            windowWithIdle.requestIdleCallback(() => {
              lastFetchTime.current = 0;
            }, { timeout: 500 });
          } else {
            setTimeout(() => {
              lastFetchTime.current = 0;
            }, 200);
          }
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setNotes([]);
      setLoading(false);
      isInitialized.current = false;
      return;
    }

    if (!isKeyReady) {
      // Must KEEP loading=true so UI doesn't flash empty state while waiting for keyring
      return;
    }

    if (!canDecrypt(encryptionKey, dek)) {
      setLoading(false);
      return;
    }

    if (document.hidden || isFetching.current || isRefreshing.current) {
      return;
    }

    const now = Date.now();
    const shouldRefetch = !isInitialized.current || (now - lastFetchTime.current > CACHE_DURATION);

    if (!shouldRefetch) return;

    setLoading(true);
    isFetching.current = true;

    const fetchNotes = async () => {
      try {
        const { count, error: countError } = await notesApi.getNotesCount(user.id);

        if (countError && import.meta.env.DEV) {
          console.log("[ERROR]", 'Error getting notes count:', countError);
        }

        const total = count ?? 0;
        setTotalNotesCount(total);
        dynamicLimit.current = PAGINATION_LIMIT;

        const { data, error } = await notesApi.getNotesPaginated(user.id, 0, dynamicLimit.current);

        if (error) {
          if (import.meta.env.DEV) console.log("[ERROR]", 'Error fetching notes:', error);
          setLoading(false);
          isFetching.current = false;
          return;
        }

        if (data) {
          const mappedNotes = await mapRawNotes(user.id, data, encryptionKey, keyring, dek);

          setNotes((prev) => {
            const serverIds = new Set(mappedNotes.map((n) => n.id));
            const recentLocalOnly = prev.filter(
              (n) => !serverIds.has(n.id) && Date.now() - n.timestamp < 60000
            );
            return [...recentLocalOnly, ...mappedNotes];
          });

          // Clear content-fetch deduplication set so the lazy-load effect
          // can re-run for notes in the new page if their content is empty.
          contentFetchedFor.current.clear();

          // Seed IndexedDB with raw encrypted rows (offline-first)
          syncManager.seedLocalNotes(user.id, data.map(row => ({
            id: row.id,
            user_id: user.id!,
            title: row.title,
            content: row.content ?? '',
            contentLoaded: 'content' in row,
            timestamp: row.timestamp,
            pinned: !!row.pinned,
            labels: row.labels || [],
            archived: !!row.archived,
            encrypted: !!row.encrypted,
          }))).catch((err) => {
            if (import.meta.env.DEV) console.log('[WARN]', '[Fetcher] seedLocalNotes ignored:', err);
          });

          currentOffset.current = data.length;
          setHasMore(currentOffset.current < total);
          lastFetchTime.current = Date.now();
          isInitialized.current = true;
        }
        setLoading(false);
        isFetching.current = false;
      } catch (err) {
        if (import.meta.env.DEV) console.log("[ERROR]", 'Error fetching notes:', err);
        
        // Offline fallback
        if (isKeyReady && canDecrypt(encryptionKey, dek)) {
          syncManager.getLocalNotes(user.id)
            .then(async (localRows) => {
              if (!localRows.length) return;
              const mapped = await mapRawNotes(user.id, localRows, encryptionKey, keyring, dek);
              if (mapped.length > 0) {
                setNotes(mapped);
                isInitialized.current = true;
              }
            })
            .catch((err) => {
              if (import.meta.env.DEV) console.log('[WARN]', '[Fetcher] getLocalNotes fallback ignored:', err);
            });
        }
        setLoading(false);
        isFetching.current = false;
      }
    };

    fetchNotes();
  }, [user, isKeyReady, encryptionKey, keyring, dek, setNotes, setTotalNotesCount]);

  // Restore active note if it's outside the currently loaded notes array.
  // This handles two scenarios:
  // 1. Initial page load: the persisted activeNoteId isn't in the first page.
  // 2. Search result click: the selected note isn't in the paginated window.
  // Uses a per-note-ID Set instead of a one-shot boolean so that every unique
  // note selection can trigger a restore, not just the first one.
  useEffect(() => {
    if (
      notes.length > 0 &&
      activeNoteId &&
      !restoredNoteIds.current.has(activeNoteId) &&
      user &&
      isKeyReady &&
      canDecrypt(encryptionKey, dek)
    ) {
      const noteExists = notes.some((note) => note.id === activeNoteId);
      if (!noteExists) {
        restoredNoteIds.current.add(activeNoteId);
        let isActive = true;
        (async () => {
          try {
            const { data, error } = await notesApi.getNoteById(activeNoteId, user.id);

            if (!isActive) return;

            if (error || !data) {
              setActiveNoteId(notes[0]?.id ?? null);
              return;
            }

            const restoredNote = await mapRawNoteToNote(data, encryptionKey, keyring, dek);
            if (!isActive) return;

            if (!restoredNote) {
              setActiveNoteId(notes[0]?.id ?? null);
              return;
            }

            setNotes((prev) => {
              if (prev.some((n) => n.id === restoredNote.id)) return prev;
              return [...prev, restoredNote];
            });
          } catch {
            if (isActive) {
              setActiveNoteId(notes[0]?.id ?? null);
            }
          }
        })();
        // Cleanup: mark effect as stale if a new effect runs before this
        // async operation completes (e.g. user clicks another search result).
        return () => { isActive = false; };
      }
    }
  }, [notes, activeNoteId, user, isKeyReady, encryptionKey, keyring, dek, setActiveNoteId, setNotes]);

  // Fetch full note content on demand when the active note was loaded
  // from a list-only query (no content column) or when content decryption
  // previously failed ([Unreadable]). Re-fetching from the DB and retrying
  // decryption can recover from transient failures (e.g. key derivation timing).
  useEffect(() => {
    if (!activeNoteId || !user || !isKeyReady || !canDecrypt(encryptionKey, dek)) return;

    const activeNote = notes.find((n) => n.id === activeNoteId);

    // Trigger fetch when:
    // 1. contentLoaded === false → note was fetched from paginated list (no content column)
    // 2. content === UNREADABLE_MARKER → previous decryption failed, retry with fresh key
    // Do NOT trigger on content === "" alone: a note may genuinely be empty and we
    // should not fetch it indefinitely in an infinite loop.
    const needsFetch = activeNote && (
      activeNote.contentLoaded === false ||
      activeNote.content === UNREADABLE_MARKER
    );
    if (!activeNote || !needsFetch) {
      return;
    }

    if (contentFetchedFor.current.has(activeNoteId)) {
      return;
    }

    contentFetchedFor.current.add(activeNoteId);

    (async () => {
      try {
        const { data, error } = await notesApi.getNoteById(activeNoteId, user.id);
        if (error || !data) {
          // Network / API failure — allow retry on next trigger
          // (e.g. when contentFetchedFor is cleared by a full refresh).
          contentFetchedFor.current.delete(activeNoteId);
          if (import.meta.env.DEV) {
            console.log("[WARN]", `[Fetcher] getNoteById failed for ${activeNoteId}:`,
              error instanceof Error ? error.message : 'API error');
          }
          return;
        }

        // Invalidate stale cache entry (which may have empty content from list fetch
        // or a previously failed decryption result)
        removeCachedDecryption(activeNoteId);

        const fullNote = await mapRawNoteToNote(data, encryptionKey, keyring, dek);

        if (!fullNote) {
          if (import.meta.env.DEV) {
            console.log("[WARN]", `[Fetcher] mapRawNoteToNote returned null for ${activeNoteId}`);
          }
          // Allow retry: key may not have been ready yet
          contentFetchedFor.current.delete(activeNoteId);
          return;
        }

        // fullNote from getNoteById always has content loaded
        let finalNote = { ...fullNote, contentLoaded: true };

        // ── Auto-Recovery for data lost to the empty-content save bug ──
        // If the server returns empty content, check if IndexedDB has the original data.
        if (fullNote.content === "") {
          try {
            const localNote = await syncManager.getLocalNote(activeNoteId);
            if (localNote && shouldRecoverLocal(localNote, fullNote)) {
              const mappedLocal = await mapRawNoteToNote(localNote, encryptionKey, keyring, dek);
              if (mappedLocal && mappedLocal.content) {
                finalNote = { ...mappedLocal, contentLoaded: true };
                // Silently push the recovered content back to the server
                notesApi.updateNote(activeNoteId, user.id, { content: localNote.content }).catch(e => {
                  if (import.meta.env.DEV) console.log("[WARN]", "Failed to recover note to server", e);
                });
              }
            }
          } catch (e) {
            if (import.meta.env.DEV) console.log("[WARN]", "Recovery failed", e);
          }
        }

        setNotes((prev) =>
          prev.map((n) => (n.id === activeNoteId ? mergeFetchedNote(n, activeNote, finalNote) : n))
        );
      } catch (err) {
        // Unexpected error — allow retry on next trigger
        contentFetchedFor.current.delete(activeNoteId);
        if (import.meta.env.DEV) {
          console.log("[WARN]", `[Fetcher] Content fetch error for ${activeNoteId}:`,
            err instanceof Error ? err.message : 'Fetch error');
        }
      }
    })();
  }, [activeNoteId, notes, user, isKeyReady, encryptionKey, keyring, dek, setNotes]);

  // Fetch missing note contents in the background sequentially
  useEffect(() => {
    if (!user || !isKeyReady || !canDecrypt(encryptionKey, dek) || notes.length === 0) return;

    // Find all notes in the list that do not have their content loaded yet
    const unloadedNotes = notes.filter(
      (n) => n.contentLoaded === false && !contentFetchedFor.current.has(n.id)
    );

    if (unloadedNotes.length === 0) return;

    // Process one note at a time
    const nextNote = unloadedNotes[0];
    contentFetchedFor.current.add(nextNote.id);

    (async () => {
      try {
        const { data, error } = await notesApi.getNoteById(nextNote.id, user.id);
        if (error || !data) {
          // Keep it in contentFetchedFor to avoid infinite retry loop
          if (import.meta.env.DEV) {
            console.log("[WARN]", `[Fetcher] Background getNoteById failed for ${nextNote.id}`);
          }
          return;
        }

        removeCachedDecryption(nextNote.id);
        const fullNote = await mapRawNoteToNote(data, encryptionKey, keyring, dek);

        if (!fullNote) {
          // Keep in contentFetchedFor to avoid infinite retry loop
          return;
        }

        const finalNote = { ...fullNote, contentLoaded: true };

        // Seed to local DB so future loads are instant
        syncManager.seedLocalNotes(user.id, [data].map(row => ({
          id: row.id,
          user_id: user.id!,
          title: row.title,
          content: row.content ?? '',
          contentLoaded: true,
          timestamp: row.timestamp,
          pinned: !!row.pinned,
          labels: row.labels || [],
          archived: !!row.archived,
          encrypted: !!row.encrypted,
        }))).catch((err) => {
          if (import.meta.env.DEV) console.log('[WARN]', '[Fetcher] seedLocalNotes ignored:', err);
        });

        setNotes((prev) =>
          prev.map((n) => (n.id === nextNote.id ? mergeFetchedNote(n, nextNote, finalNote) : n))
        );
      } catch (err) {
        if (import.meta.env.DEV) {
          console.log("[WARN]", `[Fetcher] Background content fetch error for ${nextNote.id}:`, err);
        }
      }
    })();
  }, [notes, user, isKeyReady, encryptionKey, keyring, dek, setNotes]);

  const loadMoreNotes = useCallback(async () => {
    // Block pagination while a full refresh is in progress to prevent
    // interleaved async setNotes calls and offset desync.
    if (!user || !isKeyReady || !canDecrypt(encryptionKey, dek) || isLoadingMore || !hasMore || isRefreshing.current) {
      return;
    }

    setIsLoadingMore(true);
    const loadLimit = PAGINATION_LIMIT;

    try {
      const { data, error } = await notesApi.getNotesPaginated(user.id, currentOffset.current, loadLimit);

      if (error) {
        if (import.meta.env.DEV) console.log("[ERROR]", '[Pagination] Error loading more notes:', error);
        setIsLoadingMore(false);
        return;
      }

      if (data) {
        const mappedNotes = await mapRawNotes(user.id, data, encryptionKey, keyring, dek);

        setNotes((prev) => {
          const existingIds = new Set(prev.map(note => note.id));
          const uniqueNewNotes = mappedNotes.filter(note => !existingIds.has(note.id));
          return [...prev, ...uniqueNewNotes];
        });
        currentOffset.current += data.length;
        setHasMore(currentOffset.current < totalNotesCount);
      }
      setIsLoadingMore(false);
    } catch (err) {
      if (import.meta.env.DEV) console.log("[ERROR]", '[Pagination] Unexpected error:', err);
      setIsLoadingMore(false);
    }
  }, [user, isKeyReady, encryptionKey, keyring, dek, isLoadingMore, hasMore, totalNotesCount, setNotes]);

  const loadAllNotes = useCallback(async () => {
    if (!user || !isKeyReady || !canDecrypt(encryptionKey, dek) || isLoadingMore) {
      return;
    }

    if (isAllNotesLoaded(user.id)) {
      const cachedNotes = getCachedNotes(user.id);
      if (cachedNotes && cachedNotes.length > 0) {
        setNotes(cachedNotes);
        setHasMore(false);
        currentOffset.current = cachedNotes.length;
        return;
      }
    }

    if (!hasMore) return;
    setIsLoadingMore(true);

    try {
      const { data, error } = await notesApi.getNotesPaginated(user.id, currentOffset.current, 10000);

      if (error) {
        if (import.meta.env.DEV) console.log("[ERROR]", 'Error loading all notes:', error);
        setIsLoadingMore(false);
        return;
      }

      if (!data) {
        setHasMore(false);
        setIsLoadingMore(false);
        return;
      }

      const mappedNotes = await mapRawNotes(user.id, data, encryptionKey, keyring, dek);

      setNotes((prev) => {
        const existingIds = new Set(prev.map(note => note.id));
        const uniqueNewNotes = mappedNotes.filter(note => !existingIds.has(note.id));
        const allNotes = [...prev, ...uniqueNewNotes];

        setCachedNotes(user.id, allNotes);
        setAllNotesLoaded(user.id, true);

        return allNotes;
      });

      currentOffset.current += data.length;
      setHasMore(false);
      setIsLoadingMore(false);
    } catch (err) {
      if (import.meta.env.DEV) console.log("[ERROR]", 'Error loading all notes:', err);
      setIsLoadingMore(false);
    }
  }, [user, isKeyReady, encryptionKey, keyring, dek, isLoadingMore, hasMore, setNotes]);

  const refreshNotes = useCallback(() => {
    if (!user) return;
    if (!isKeyReady || !canDecrypt(encryptionKey, dek)) {
      setLoading(false);
      return;
    }

    // Prevent concurrent fetches — the main fetch effect or a previous
    // refresh may still be in flight.
    if (isFetching.current) return;

    clearNotesCache(user.id);
    isInitialized.current = false;
    lastFetchTime.current = 0;
    currentOffset.current = 0;
    contentFetchedFor.current.clear();
    isRefreshing.current = true; // Block loadMoreNotes during refresh
    setHasMore(true);
    setLoading(true);

    const refreshNotesAsync = async () => {
      try {
        const { count, error: countError } = await notesApi.getNotesCount(user.id);

        if (countError && import.meta.env.DEV) console.log("[ERROR]", countError);

        const total = count ?? 0;
        setTotalNotesCount(total);
        dynamicLimit.current = PAGINATION_LIMIT;

        const { data, error } = await notesApi.getNotesPaginated(user.id, 0, dynamicLimit.current);

        if (error) {
          if (import.meta.env.DEV) console.log("[ERROR]", error);
          setLoading(false);
          isRefreshing.current = false;
          return;
        }

        if (data) {
          const mappedNotes = await mapRawNotes(user.id, data, encryptionKey, keyring, dek);

          setNotes(mappedNotes);
          currentOffset.current = data.length;
          setHasMore(currentOffset.current < total);
          lastFetchTime.current = Date.now();
          isInitialized.current = true;

          if (pendingActiveNoteIdRef.current) {
            const pendingId = pendingActiveNoteIdRef.current;
            const noteExists = mappedNotes.some((n) => n.id === pendingId);
            if (noteExists) {
              setActiveNoteId(pendingId);
              pendingActiveNoteIdRef.current = null;
            } else {
              try {
                const { data: singleNote, error: singleError } = await notesApi.getNoteById(pendingId, user.id);

                if (!singleError && singleNote) {
                  const restoredNote = await mapRawNoteToNote(singleNote, encryptionKey, keyring, dek);
                  if (!restoredNote) {
                    pendingActiveNoteIdRef.current = null;
                    throw new Error("Failed to map pending note");
                  }

                  setNotes((prev) => {
                    if (prev.some((n) => n.id === restoredNote.id)) return prev;
                    return [restoredNote, ...prev];
                  });
                  setActiveNoteId(pendingId);
                }
              } catch {
                // Ignore errors restoring from single-note fetch
              }
              pendingActiveNoteIdRef.current = null;
            }
          }
        }
        setLoading(false);
        isRefreshing.current = false;
      } catch (err) {
        if (import.meta.env.DEV) console.log("[ERROR]", err);
        setLoading(false);
        isRefreshing.current = false;
      }
    };

    refreshNotesAsync();
  }, [user, isKeyReady, encryptionKey, keyring, dek, setActiveNoteId, setNotes, setTotalNotesCount]);

  useEffect(() => {
    const handleNotesRefresh = (e: Event) => {
      const customEvent = e as CustomEvent<{ noteId?: string }>;
      const noteId = customEvent.detail?.noteId;
      if (noteId) {
        pendingActiveNoteIdRef.current = noteId;
      }
      refreshNotes();
    };

    window.addEventListener('satset-notes-refresh', handleNotesRefresh);
    return () => {
      window.removeEventListener('satset-notes-refresh', handleNotesRefresh);
    };
  }, [refreshNotes]);

  const getAllNotesForExport = useCallback(async (): Promise<Note[]> => {
    if (!user || !isKeyReady || !canDecrypt(encryptionKey, dek)) {
      return notes;
    }

    try {
      const { data, error } = await notesApi.getAllNotesForExport(user.id);

      if (error || !data) return notes;

      const allNotes = await mapRawNotes(user.id, data, encryptionKey, keyring, dek);

      return allNotes;
    } catch {
      return notes;
    }
  }, [user, isKeyReady, encryptionKey, keyring, dek, notes]);

  const checkAllNotesLoaded = useCallback(() => {
    if (!user) return false;
    return isAllNotesLoaded(user.id);
  }, [user]);

  // Search runs over the notes already decrypted in memory; the term never
  // leaves the device.
  const searchNotes = useCallback((query: string): Promise<Note[]> => {
    notesSearchCache.updateIndex(notes);
    return Promise.resolve(notesSearchCache.filterNotes(notes, query, null));
  }, [notes]);

  return {
    loading,
    hasMore,
    isLoadingMore,
    loadMoreNotes,
    loadAllNotes,
    refreshNotes,
    getAllNotesForExport,
    checkAllNotesLoaded,
    searchNotes,
  };
}
