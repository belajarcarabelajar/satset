import { useState, useCallback } from "react";
import type { Note } from "@/hooks/useNotes";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useEncryption } from "@/hooks/useEncryption";
import type { EncryptionConfig } from "@/types/encryption";
import { isKeyValid } from "@/lib/encryption";

import { useActiveNote, getInitialActiveNoteId } from "./useActiveNote";
import { useNotesFetcher, mapRawNoteToNote } from "./useNotesFetcher";
import { useNotesMutator } from "./useNotesMutator";
import { useRealtimeNotes } from "./useRealtimeNotes";
import type { RealtimeNotePayload } from "./useRealtimeNotes";

export const useSupabaseNotes = () => {
  const { user, session } = useSupabaseAuth();
  const { currentTier } = useSubscription();
  const { encryptionKey, keyring, isKeyReady, encryptionSalt, dek, keyId } = useEncryption(session);
  const encryption: EncryptionConfig = { isKeyReady, encryptionKey, encryptionSalt, keyring, dek, keyId };

  const [notes, setNotes] = useState<Note[]>([]);
  const [totalNotesCount, setTotalNotesCount] = useState<number>(0);
  const [activeNoteIdRaw, setActiveNoteIdRaw] = useState<string | null>(getInitialActiveNoteId());

  // 1. Fetcher Module (READ)
  const {
    loading,
    hasMore,
    isLoadingMore,
    loadMoreNotes,
    loadAllNotes,
    refreshNotes,
    getAllNotesForExport,
    checkAllNotesLoaded,
    searchNotes,
  } = useNotesFetcher({
    user,
    notes,
    setNotes,
    encryption,
    setTotalNotesCount,
    totalNotesCount,
    activeNoteId: activeNoteIdRaw,
    setActiveNoteId: setActiveNoteIdRaw, 
  });

  // 2. Active Note Module (UI STATE)
  const {
    setActiveNoteId,
    activeNote,
    totalActiveNotes,
    markJustDeleted,
  } = useActiveNote(notes, hasMore, activeNoteIdRaw, setActiveNoteIdRaw);

  // 3. Mutator Module (WRITE)
  const {
    createNote,
    updateNote,
    deleteNote,
    togglePinned,
  } = useNotesMutator({
    user,
    setNotes,
    currentTier,
    totalNotesCount,
    setTotalNotesCount,
    encryption,
    markJustDeleted,
    activeNoteId: activeNoteIdRaw,
    setActiveNoteId,
  });

  // ── Realtime handlers ──────────────────────────────────────────────────
  // Only applied when the event comes from another session. Local mutations
  // already update state optimistically via useNotesMutator.

  const handleRealtimeInsert = useCallback(async (raw: RealtimeNotePayload) => {
    if (!isKeyValid(encryptionKey) && !dek) return; // key not ready yet; next refresh will include the note
    const mapped = await mapRawNoteToNote(raw, encryptionKey, keyring, dek);
    if (!mapped) return;
    setNotes((prev) => {
      // Ignore if this note is already in state (from optimistic insert)
      if (prev.some((n) => n.id === mapped.id)) return prev;
      return [mapped, ...prev];
    });
    setTotalNotesCount((prev) => prev + 1);
  }, [encryptionKey, keyring, dek]);

  const handleRealtimeUpdate = useCallback(async (raw: RealtimeNotePayload) => {
    if (!isKeyValid(encryptionKey) && !dek) return;
    const mapped = await mapRawNoteToNote(raw, encryptionKey, keyring, dek);
    if (!mapped) return;
    setNotes((prev) =>
      prev.map((n) => (n.id === mapped.id ? mapped : n))
    );
  }, [encryptionKey, keyring, dek]);

  const handleRealtimeDelete = useCallback((deletedId: string) => {
    setNotes((prev) => {
      const exists = prev.some((n) => n.id === deletedId);
      if (!exists) return prev; // already removed by optimistic delete
      return prev.filter((n) => n.id !== deletedId);
    });
    setTotalNotesCount((prev) => Math.max(0, prev - 1));
  }, []);

  useRealtimeNotes({
    userId: user?.id,
    onInsert: handleRealtimeInsert,
    onUpdate: handleRealtimeUpdate,
    onDelete: handleRealtimeDelete,
  });

  return {
    notes,
    activeNoteId: activeNoteIdRaw,
    setActiveNoteId,
    createNote,
    updateNote,
    deleteNote,
    togglePinned,
    activeNote,
    totalActiveNotes,
    loading,
    refreshNotes,
    hasMore,
    isLoadingMore,
    loadMoreNotes,
    loadAllNotes,
    getAllNotesForExport,
    totalNotesCount,
    checkAllNotesLoaded,
    searchNotes,
  };
};
