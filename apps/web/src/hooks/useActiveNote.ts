import { useCallback, useRef, useEffect, useMemo } from 'react';
import type { Note } from '@/hooks/useNotes';

const ACTIVE_NOTE_STORAGE_KEY = 'satset-activeNoteId';

export function getInitialActiveNoteId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_NOTE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function useActiveNote(
  notes: Note[], 
  hasMore: boolean,
  activeNoteId: string | null,
  setActiveNoteIdRaw: (id: string | null) => void
) {

  // Wrapper that keeps localStorage in sync whenever activeNoteId changes
  const setActiveNoteId = useCallback((id: string | null) => {
    setActiveNoteIdRaw(id);
    try {
      if (id) {
        localStorage.setItem(ACTIVE_NOTE_STORAGE_KEY, id);
      } else {
        localStorage.removeItem(ACTIVE_NOTE_STORAGE_KEY);
      }
    } catch {
      // localStorage unavailable
    }
  }, [setActiveNoteIdRaw]);

  // Flag to prevent auto-select from overriding post-deletion redirect to start page
  const justDeletedRef = useRef(false);
  const markJustDeleted = useCallback(() => {
    justDeletedRef.current = true;
    setActiveNoteId(null);
  }, [setActiveNoteId]);

  const hasNotesEverLoaded = useRef(false);

  useEffect(() => {
    if (notes.length > 0) {
      hasNotesEverLoaded.current = true;

      if (!activeNoteId) {
        if (justDeletedRef.current) {
          return; // keep showing empty state after deletion
        }
        setActiveNoteId(notes[0].id);
      } else {
        justDeletedRef.current = false;
        // Don't immediately reset when note isn't found in the loaded array.
        // The restore-active-note mechanism in useNotesFetcher will attempt to
        // fetch the note from the server (handles search results outside the
        // paginated window). If the note doesn't exist on the server, that
        // mechanism resets to notes[0].
      }
    }

    if (notes.length === 0 && activeNoteId && hasNotesEverLoaded.current) {
      setActiveNoteId(null);
    }
  }, [notes, activeNoteId, hasMore, setActiveNoteId]);

  const activeNote = useMemo(() => {
    return notes.find((note) => note.id === activeNoteId) || null;
  }, [notes, activeNoteId]);

  const activeNotesCount = useMemo(() => {
    return notes.filter((note) => !note.archived).length;
  }, [notes]);

  return {
    setActiveNoteId,
    activeNote,
    totalActiveNotes: activeNotesCount,
    markJustDeleted,
  };
}
