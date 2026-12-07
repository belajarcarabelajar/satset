import { useState } from "react";
import type { Note } from "@/lib/notes";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useEncryption } from "@/hooks/useEncryption";
import type { EncryptionConfig } from "@/types/encryption";

import { useActiveNote, getInitialActiveNoteId } from "./useActiveNote";
import { useNotesFetcher } from "./useNotesFetcher";
import { useNotesMutator } from "./useNotesMutator";

export const useCloudNotes = () => {
  const { user, session } = useAuth();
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
