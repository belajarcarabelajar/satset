import { useState, useEffect, useMemo } from 'react';

export interface Note {
  id: string;
  title: string;
  content: string;
  contentLoaded?: boolean;
  timestamp: number;
  pinned: boolean;
  labels?: string[];       // User-defined label strings (variable length)
  archived?: boolean;
  encrypted?: boolean;     // True when note content is AES-GCM encrypted
  encryption_version?: string;
}

/**
 * useNotes — localStorage-backed note management for demo mode.
 *
 * This is the simplified (non-Supabase, non-encrypted) version used
 * when no user is authenticated. Notes are persisted in localStorage
 * and sorted by archive → pinned → timestamp for sidebar display.
 */
export const useNotes = () => {
  const [notes, setNotes] = useState<Note[]>(() => {
    const savedNotes = localStorage.getItem('lightNotes');
    return savedNotes ? JSON.parse(savedNotes) : [];
  });
  
  const [activeNoteId, setActiveNoteId] = useState<string | null>(() => {
    if (notes.length > 0) {
      return notes[0].id;
    }
    return null;
  });

  useEffect(() => {
    localStorage.setItem('lightNotes', JSON.stringify(notes));
  }, [notes]);

  const createNote = async () => {
    const newNote: Note = {
      id: Date.now().toString(),
      title: 'Untitled Note',
      content: '',
      timestamp: Date.now(),
      pinned: false,
      labels: [], // Start with empty labels
      archived: false
    };
    setNotes(prev => [newNote, ...prev]);
    setActiveNoteId(newNote.id);
    return newNote;
  };

  const updateNote = async (id: string, updates: Partial<Note>) => {
    setNotes(prev => prev.map(note =>
      note.id === id
        ? { ...note, ...updates, timestamp: Date.now() }
        : note
    ));
  };

  const deleteNote = (id: string) => {
    setNotes(prev => prev.filter(note => note.id !== id));
    if (activeNoteId === id) {
      const remainingNotes = notes.filter(note => note.id !== id);
      setActiveNoteId(remainingNotes.length > 0 ? remainingNotes[0].id : null);
    }
  };

  const togglePinned = (id: string) => {
    setNotes(prev => prev.map(note => 
      note.id === id 
        ? { ...note, pinned: !note.pinned, timestamp: Date.now() } 
        : note
    ));
  };

  const activeNote = useMemo(() => {
    return notes.find(note => note.id === activeNoteId) || null;
  }, [notes, activeNoteId]);

  /**
   * Notes sorted by: non-archived first, then pinned first, then newest first.
   * This order matches the sidebar display priority.
   */
  const sortedNotes = useMemo(() => {
    return [...notes].sort((a, b) => {
      // First filter by archived status (non-archived first)
      if (!a.archived && b.archived) return -1;
      if (a.archived && !b.archived) return 1;
      
      // Then sort by pinned status for non-archived notes
      if (!a.archived && !b.archived) {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
      }
      
      // Then sort by timestamp (newest first)
      return b.timestamp - a.timestamp;
    });
  }, [notes]);

  // Get total non-archived notes count
  const activeNotesCount = useMemo(() => {
    return notes.filter(note => !note.archived).length;
  }, [notes]);

  return {
    notes: sortedNotes,
    activeNoteId,
    setActiveNoteId,
    createNote,
    updateNote,
    deleteNote,
    togglePinned,
    activeNote,
    totalActiveNotes: activeNotesCount
  };
};

export const getFormattedDate = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const getStats = (text: string) => {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const characters = text.length;
  const sentences = text.trim() ? text.split(/[.!?]+\s/).filter(Boolean).length : 0;
  
  return { words, characters, sentences };
};
