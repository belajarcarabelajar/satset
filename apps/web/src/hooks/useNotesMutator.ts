import { useCallback, useRef, useEffect } from 'react';
import { notesApi } from '@/api/notesApi';
import type { Note } from '@/hooks/useNotes';
import type { User } from '@supabase/supabase-js';
import { NoteLimitError, NoteService } from '@/services/NoteService';
import { queueNoteForSync } from '@/lib/pwaNotesQueue';
import { encryptText, encryptNoteFields, isKeyValid } from '@/lib/encryption';
import { addNoteToCache, updateCachedNote, removeNoteFromCache } from '@/lib/notesCache';
import { syncManager } from '@/lib/syncManager';
import { toast } from 'sonner';
import { removeCachedDecryption, UNREADABLE_MARKER } from './useNotesFetcher';
import type { EncryptionConfig } from '@/types/encryption';
import { encryptV3 } from '@/lib/e2ee/keys';

/**
 * Replaces title and content in `target` with v3 blobs. The [Unreadable] marker is left
 * as is so the caller drops it instead of storing it encrypted.
 */
const encryptUpdatesV3 = async (
  target: Record<string, unknown>,
  updates: Partial<Note>,
  dek: CryptoKey,
  keyId: string,
): Promise<void> => {
  let touched = false;
  for (const field of ['title', 'content'] as const) {
    const value = updates[field];
    if (typeof value === 'string' && value !== UNREADABLE_MARKER) {
      target[field] = await encryptV3(value, dek, keyId);
      touched = true;
    }
  }
  if (touched) {
    target.encrypted = true;
    target.encryption_version = 'v3';
  }
};

export interface UseNotesMutatorProps {
  user: User | null;
  setNotes: React.Dispatch<React.SetStateAction<Note[]>>;
  currentTier: string;
  totalNotesCount: number;
  setTotalNotesCount: React.Dispatch<React.SetStateAction<number>>;
  encryption: EncryptionConfig;
  markJustDeleted: () => void;
  activeNoteId: string | null;
  setActiveNoteId: (id: string | null) => void;
}

function showNoteLimitToast(): void {
  toast.error('Batas catatan gratis tercapai', {
    description: 'Paket Free maksimal 50 catatan. Silakan upgrade plan Anda untuk menambah catatan tanpa batas.',
  });
}

export function useNotesMutator({
  user,
  setNotes,
  currentTier,
  totalNotesCount,
  setTotalNotesCount,
  encryption,
  markJustDeleted,
  activeNoteId,
  setActiveNoteId,
}: UseNotesMutatorProps) {
  const { isKeyReady, encryptionKey, encryptionSalt } = encryption;
  const dek = encryption.dek ?? null;
  const keyId = encryption.keyId ?? null;

  // Use a ref to track the latest activeNoteId without recreation penalty of callbacks
  const activeNoteIdRef = useRef(activeNoteId);
  useEffect(() => {
    activeNoteIdRef.current = activeNoteId;
  }, [activeNoteId]);

  const createNote = useCallback(
    async (initialTitle = 'Untitled Note', initialContent = '') => {
      if (!user) return null;

      // Pricing Limitation Check
      if (currentTier === 'free' && totalNotesCount >= 50) {
        showNoteLimitToast();
        return null;
      }

      // 1. Optimistic UI update
      const tempId = crypto.randomUUID();
      const tempNote: Note = {
        id: tempId,
        title: initialTitle,
        content: initialContent,
        contentLoaded: true,
        timestamp: Date.now(),
        pinned: false,
        labels: [],
        archived: false,
        encrypted: false,
      };

      setNotes((prev) => [tempNote, ...prev]);
      setTotalNotesCount((prev) => prev + 1);
      
      // Select the temp note immediately to make redirection instantaneous
      setActiveNoteId(tempId);
      // The effect that syncs the ref runs only after a render; the checks below may come first.
      activeNoteIdRef.current = tempId;

      // 2. Network & Storage Layer (NoteService handles encryption, local DB, & Supabase)
      const { note: finalNote, error } = await NoteService.createEncryptedNote({
        id: tempId,
        timestamp: tempNote.timestamp,
        userId: user.id,
        rawTitle: initialTitle,
        rawContent: initialContent,
        encryptionKey,
        encryptionSalt,
        dek,
        keyId,
        labels: [],
        pinned: false,
        archived: false,
      });

      // The server count is authoritative when the client count was stale.
      if (error instanceof NoteLimitError) {
        setNotes((prev) => prev.filter((n) => n.id !== tempId));
        setTotalNotesCount((prev) => Math.max(0, prev - 1));
        if (activeNoteIdRef.current === tempId) setActiveNoteId(null);
        showNoteLimitToast();
        return null;
      }

      // 3. Replace the temp UI placeholder with the final note from NoteService.
      // NoteService generates its own UUID internally, so the final note ID
      // will differ from tempId — we must swap them in the state array.
      
      if (finalNote) {
        setNotes((prev) =>
          prev.map((n) => (n.id === tempId ? finalNote : n))
        );
      }

      if (error && import.meta.env.DEV) {
        // eslint-disable-next-line no-console
        console.error('[Mutator] Note created offline or error occurred:', error);
      } else if (!error) {
        addNoteToCache(user.id, finalNote);
      }

      // Seamlessly transition the active selection from tempId to finalNote.id
      // if the user has not clicked away onto another note.
      if (activeNoteIdRef.current === tempId) {
        setActiveNoteId(finalNote.id);
      }

      return finalNote;
    },
    [user, currentTier, totalNotesCount, encryptionKey, encryptionSalt, dek, keyId, setNotes, setTotalNotesCount, setActiveNoteId]
  );

  const updateNote = useCallback(
    async (id: string, updates: Partial<Note>): Promise<boolean> => {
      if (!user) return false;

      let originalNote: Note | undefined;
      const newTimestamp = Date.now();

      // Optimistic update — update React state with newTimestamp so subsequent edits
      // use the updated timestamp for OCC checks in D1.
      setNotes((prev) => {
        originalNote = prev.find((note) => note.id === id);
        return prev.map((note) =>
          note.id === id ? { ...note, ...updates, timestamp: newTimestamp } : note
        );
      });

      const updatesToSave: Record<string, unknown> = {
        ...updates,
        timestamp: newTimestamp,
      };
      // What the offline queue stores: the encrypted update whenever a key encrypted it.
      let queuedUpdates: Record<string, unknown> = updates;

      // Undo only this save: skipped once a newer edit moved the timestamp, and limited to
      // the fields this save changed so other changes to the note survive.
      const rollback = () => {
        const original = originalNote;
        if (!original) return;
        const fields = Object.keys(updates) as (keyof Note)[];
        const restoredFields = Object.fromEntries(fields.map((field) => [field, original[field]]));
        setNotes((prev) =>
          prev.map((note) =>
            note.id === id && note.timestamp === newTimestamp
              ? { ...note, ...restoredFields, timestamp: original.timestamp }
              : note
          )
        );
      };

      try {
        if (dek || keyId) {
          try {
            if (!dek || !keyId) throw new Error('E2EE key is locked');
            await encryptUpdatesV3(updatesToSave, updates, dek, keyId);
          } catch {
            // No plaintext fallback: the edit stays in the editor and its draft until a key can encrypt it.
            rollback();
            return false;
          }
          queuedUpdates = updatesToSave;
        } else if (isKeyReady && isKeyValid(encryptionKey) && encryptionSalt) {
          try {
            const titleText = (updates.title !== undefined && updates.title !== null) ? updates.title : null;
            // Never persist the [Unreadable] marker — it would permanently replace
            // the real encrypted content. Treat it as "no update" so the original
            // ciphertext in the DB is preserved for a future decryption retry.
            const contentText = (updates.content !== undefined && updates.content !== null && updates.content !== UNREADABLE_MARKER) ? updates.content : null;

            if (titleText !== null && contentText !== null) {
              // Both fields present — use encryptNoteFields to guarantee unique IVs
              const { encryptedTitle, encryptedContent } = await encryptNoteFields(
                titleText, contentText, encryptionKey, encryptionSalt
              );
              updatesToSave.title = encryptedTitle;
              updatesToSave.content = encryptedContent;
            } else {
              if (titleText !== null) {
                updatesToSave.title = await encryptText(titleText, encryptionKey, encryptionSalt);
              }
              if (contentText !== null) {
                updatesToSave.content = await encryptText(contentText, encryptionKey, encryptionSalt);
              }
            }
            updatesToSave.encrypted = true;
            queuedUpdates = updatesToSave;
          } catch {
            // No plaintext fallback: the edit stays in the editor and its draft.
            rollback();
            return false;
          }
        }

        // Never persist the [Unreadable] marker to the database — it would
        // permanently destroy the real encrypted content.
        if (updatesToSave.content === UNREADABLE_MARKER) {
          delete updatesToSave.content;
        }
        if (updatesToSave.title === UNREADABLE_MARKER) {
          delete updatesToSave.title;
        }

        const { error } = await notesApi.updateNote(id, user.id, updatesToSave);

        if (error) {
          if (import.meta.env.DEV) {
            // eslint-disable-next-line no-console
            console.error('[Mutator] Error saving note:', error);
          }
          rollback();
          return false;
        }

        updateCachedNote(user.id, id, { ...updates, timestamp: Date.now() });
        removeCachedDecryption(id);
        return true;
      } catch (err) {
        if (import.meta.env.DEV) {
          // eslint-disable-next-line no-console
          console.error('[Mutator] Error updating note:', err);
        }
        rollback();
        // Offline queue
        queueNoteForSync({ id, updates: queuedUpdates, user_id: user.id, ts: Date.now() });
        return false;
      }
    },
    [user, isKeyReady, encryptionKey, encryptionSalt, dek, keyId, setNotes]
  );

  const deleteNote = useCallback(
    async (id: string) => {
      if (!user) return;

      let deletedNote: Note | undefined;

      // Ensure activeNote state logic knows we just deleted
      markJustDeleted();

      setNotes((prev) => {
        deletedNote = prev.find((note) => note.id === id);
        return prev.filter((note) => note.id !== id);
      });

      setTotalNotesCount((prev) => Math.max(0, prev - 1));

      // Invalidate in-memory decryption cache (Layer 1)
      removeCachedDecryption(id);

      // Offline-first approach
      syncManager.deleteLocalNote(id).catch((err) => {
        if (import.meta.env.DEV) console.log('[WARN]', '[Mutator] deleteLocalNote ignored:', err);
      });

      try {
        const { error } = await notesApi.deleteNote(id, user.id);

        if (error) {
          // Revert optimistic delete if it fails and network is actually up but blocked
          if (import.meta.env.DEV) {
            // eslint-disable-next-line no-console
            console.error('[Mutator] Error deleting note:', error);
          }
          if (deletedNote) {
            setNotes((prev) =>
              [deletedNote!, ...prev].sort((a, b) => b.timestamp - a.timestamp)
            );
            setTotalNotesCount((prev) => prev + 1);
          }
          return;
        }

        removeNoteFromCache(user.id, id);
      } catch (err) {
        if (import.meta.env.DEV) {
          // eslint-disable-next-line no-console
          console.error('[Mutator] Unexpected error deleting note:', err);
        }
        syncManager.enqueueOperation('delete', id, user.id, {}).catch((err) => {
          if (import.meta.env.DEV) console.log('[WARN]', '[Mutator] enqueueOperation ignored:', err);
        });
        removeNoteFromCache(user.id, id);
      }
    },
    [user, setNotes, setTotalNotesCount, markJustDeleted]
  );

  const togglePinned = useCallback(
    async (id: string) => {
      if (!user) return;

      // React may run the updater later (during the next render), so the value sent to the
      // API is awaited from the updater itself, not read right after setNotes.
      const originalNote = await new Promise<Note | undefined>((resolve) => {
        setNotes((prev) => {
          const found = prev.find((n) => n.id === id);
          resolve(found);
          if (!found) return prev;

          const newTimestamp = Date.now();

          const updatedNotes = prev.map((note) =>
            note.id === id ? { ...note, pinned: !found.pinned, timestamp: newTimestamp } : note
          );

          return updatedNotes.sort((a, b) => {
            if (a.pinned && !b.pinned) return -1;
            if (!a.pinned && b.pinned) return 1;
            return b.timestamp - a.timestamp;
          });
        });
      });
      if (!originalNote) return;
      const newPinnedValue = !originalNote.pinned;

      try {
        const { error } = await notesApi.toggleNotePinned(id, user.id, newPinnedValue);

        if (error) {
          if (import.meta.env.DEV) {
            // eslint-disable-next-line no-console
            console.error('[Mutator] Error toggling pin:', error);
          }
          setNotes((prev) => prev.map((note) => (note.id === id ? originalNote : note)));
        } else {
          updateCachedNote(user.id, id, { pinned: newPinnedValue, timestamp: Date.now() });
        }
      } catch (err) {
        if (import.meta.env.DEV) {
          // eslint-disable-next-line no-console
          console.error('[Mutator] Error toggling pin:', err);
        }
        setNotes((prev) => prev.map((note) => (note.id === id ? originalNote : note)));
      }
    },
    [user, setNotes]
  );

  return { createNote, updateNote, deleteNote, togglePinned };
}
