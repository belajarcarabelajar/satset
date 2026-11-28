import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useActiveNote, getInitialActiveNoteId } from '../useActiveNote';
import type { Note } from '@/hooks/useNotes';

const makeNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'note-1',
  title: 'Test Note',
  content: 'Content',
  timestamp: Date.now(),
  pinned: false,
  labels: [],
  archived: false,
  encrypted: false,
  ...overrides,
});

describe('getInitialActiveNoteId', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns null when nothing is stored', () => {
    expect(getInitialActiveNoteId()).toBeNull();
  });

  it('returns stored active note id', () => {
    localStorage.setItem('satset-activeNoteId', 'abc-123');
    expect(getInitialActiveNoteId()).toBe('abc-123');
  });
});

describe('useActiveNote', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('auto-selects first note when no activeNoteId is set', () => {
    const notes = [makeNote({ id: 'a' }), makeNote({ id: 'b' })];
    const setActiveNoteIdRaw = vi.fn();

    renderHook(() => useActiveNote(notes, false, null, setActiveNoteIdRaw));

    expect(setActiveNoteIdRaw).toHaveBeenCalledWith('a');
  });

  it('persists activeNoteId to localStorage', () => {
    const notes = [makeNote({ id: 'a' })];
    const setActiveNoteIdRaw = vi.fn();

    const { result } = renderHook(() =>
      useActiveNote(notes, false, 'a', setActiveNoteIdRaw)
    );

    act(() => {
      result.current.setActiveNoteId('a');
    });

    expect(localStorage.getItem('satset-activeNoteId')).toBe('a');
  });

  it('returns activeNote when id matches a note in the array', () => {
    const notes = [makeNote({ id: 'a' }), makeNote({ id: 'b' })];
    const setActiveNoteIdRaw = vi.fn();

    const { result } = renderHook(() =>
      useActiveNote(notes, false, 'b', setActiveNoteIdRaw)
    );

    expect(result.current.activeNote?.id).toBe('b');
  });

  it('returns null activeNote when id does not match any note', () => {
    const notes = [makeNote({ id: 'a' }), makeNote({ id: 'b' })];
    const setActiveNoteIdRaw = vi.fn();

    const { result } = renderHook(() =>
      useActiveNote(notes, false, 'nonexistent', setActiveNoteIdRaw)
    );

    expect(result.current.activeNote).toBeNull();
  });

  it('does NOT reset to notes[0] when note is not found (allows restoration)', () => {
    const notes = [makeNote({ id: 'a' }), makeNote({ id: 'b' })];
    const setActiveNoteIdRaw = vi.fn();

    // Selecting a note ID that is not in the notes array (e.g. from search)
    // should NOT immediately reset — the restoration mechanism in
    // useNotesFetcher will handle fetching the note from the server.
    renderHook(() =>
      useActiveNote(notes, false, 'search-result-id', setActiveNoteIdRaw)
    );

    // Should NOT have been called with 'a' (notes[0]) — that was the old
    // behavior that prevented search results from opening.
    const calls = setActiveNoteIdRaw.mock.calls.map(call => call[0]);
    expect(calls).not.toContain('a');
  });

  it('does NOT reset when hasMore is true and note is not found', () => {
    const notes = [makeNote({ id: 'a' })];
    const setActiveNoteIdRaw = vi.fn();

    renderHook(() =>
      useActiveNote(notes, true, 'not-loaded-yet', setActiveNoteIdRaw)
    );

    const calls = setActiveNoteIdRaw.mock.calls.map(call => call[0]);
    expect(calls).not.toContain('a');
  });

  it('sets activeNoteId to null when all notes are removed', () => {
    const setActiveNoteIdRaw = vi.fn();
    const notes = [makeNote({ id: 'a' })];

    // First render with notes
    const { rerender } = renderHook(
      ({ n, id }) => useActiveNote(n, false, id, setActiveNoteIdRaw),
      { initialProps: { n: notes, id: 'a' as string | null } }
    );

    // Rerender with empty notes
    rerender({ n: [], id: 'a' });

    expect(setActiveNoteIdRaw).toHaveBeenCalledWith(null);
  });

  it('does not auto-select after deletion', () => {
    const notes = [makeNote({ id: 'a' }), makeNote({ id: 'b' })];
    const setActiveNoteIdRaw = vi.fn();

    const { result, rerender } = renderHook(
      ({ n, id }) => useActiveNote(n, false, id, setActiveNoteIdRaw),
      { initialProps: { n: notes, id: 'a' as string | null } }
    );

    // Mark as just deleted
    act(() => {
      result.current.markJustDeleted();
    });

    // Rerender with remaining notes and null activeNoteId
    setActiveNoteIdRaw.mockClear();
    rerender({ n: [makeNote({ id: 'b' })], id: null });

    // Should not auto-select notes[0] after a deletion
    const calls = setActiveNoteIdRaw.mock.calls.map(call => call[0]);
    expect(calls).not.toContain('b');
  });

  it('counts only non-archived notes', () => {
    const notes = [
      makeNote({ id: 'a', archived: false }),
      makeNote({ id: 'b', archived: true }),
      makeNote({ id: 'c', archived: false }),
    ];
    const setActiveNoteIdRaw = vi.fn();

    const { result } = renderHook(() =>
      useActiveNote(notes, false, 'a', setActiveNoteIdRaw)
    );

    expect(result.current.totalActiveNotes).toBe(2);
  });
});
