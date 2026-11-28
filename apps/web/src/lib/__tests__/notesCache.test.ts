import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/hooks/useNotes', () => ({}));

import {
  isAllNotesLoaded,
  setAllNotesLoaded,
  getCachedNotes,
  setCachedNotes,
  clearNotesCache,
  updateCachedNote,
  addNoteToCache,
  removeNoteFromCache,
} from '@/lib/notesCache';

const makeNote = (overrides: Record<string, unknown> = {}) => ({
  id: 'note-1',
  title: 'Test Note',
  content: 'Some content',
  timestamp: 1000,
  pinned: false,
  ...overrides,
});

const storageValues = (storage: Storage): string[] => {
  const values: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key !== null) values.push(`${key}=${storage.getItem(key) ?? ''}`);
  }
  return values;
};

describe('notesCache', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    clearNotesCache('user-1');
    clearNotesCache('user-2');
    sessionStorage.clear();
    localStorage.clear();
  });

  describe('decrypted notes stay out of browser storage', () => {
    it('writes no note text to sessionStorage or localStorage', () => {
      setCachedNotes('user-1', [
        makeNote({ title: 'rahasia-judul', content: 'rahasia-isi' }),
      ] as ReturnType<typeof makeNote>[]);
      setAllNotesLoaded('user-1', true);

      const stored = [...storageValues(sessionStorage), ...storageValues(localStorage)];
      expect(stored.filter((v) => v.includes('rahasia'))).toEqual([]);
      expect(stored.filter((v) => v.startsWith('notes_'))).toEqual([]);
    });

    it('still returns the cached notes within the session', () => {
      const notes = [makeNote({ id: 'mem-1', content: 'rahasia-isi' })];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);
      setAllNotesLoaded('user-1', true);

      expect(getCachedNotes('user-1')).toEqual(notes);
      expect(isAllNotesLoaded('user-1')).toBe(true);
    });

    it('does not read notes an older version left in sessionStorage', () => {
      sessionStorage.setItem('notes_cache_user-1', JSON.stringify([makeNote({ title: 'rahasia' })]));
      sessionStorage.setItem('notes_cache_ts_user-1', Date.now().toString());
      sessionStorage.setItem('notes_all_loaded_user-1', 'true');

      expect(getCachedNotes('user-1')).toBeNull();
      expect(isAllNotesLoaded('user-1')).toBe(false);
    });

    it('removes leftover keys of the old sessionStorage cache when the module loads', async () => {
      sessionStorage.setItem('notes_cache_user-1', JSON.stringify([makeNote({ title: 'rahasia' })]));
      sessionStorage.setItem('notes_cache_ts_user-1', Date.now().toString());
      sessionStorage.setItem('notes_all_loaded_user-1', 'true');
      sessionStorage.setItem('notes_cache_user-2', JSON.stringify([makeNote({ title: 'rahasia-2' })]));
      sessionStorage.setItem('notes_cache_ts_user-2', Date.now().toString());
      sessionStorage.setItem('unrelated_key', 'keep');

      vi.resetModules();
      await import('@/lib/notesCache');

      expect(storageValues(sessionStorage)).toEqual(['unrelated_key=keep']);
    });

    it('removes the old sessionStorage keys of a user on clearNotesCache', () => {
      sessionStorage.setItem('notes_cache_user-1', JSON.stringify([makeNote({ title: 'rahasia' })]));
      sessionStorage.setItem('notes_cache_ts_user-1', Date.now().toString());
      sessionStorage.setItem('notes_all_loaded_user-1', 'true');
      sessionStorage.setItem('notes_cache_user-2', 'other');

      clearNotesCache('user-1');

      expect(storageValues(sessionStorage)).toEqual(['notes_cache_user-2=other']);
    });

    it('does not share the array passed to setCachedNotes', () => {
      const notes = [makeNote({ id: 'n1' })];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);
      notes.push(makeNote({ id: 'n2' }));

      expect(getCachedNotes('user-1')?.map((n) => n.id)).toEqual(['n1']);
    });
  });

  describe('isAllNotesLoaded / setAllNotesLoaded', () => {
    it('should return false when nothing is set', () => {
      expect(isAllNotesLoaded('user-1')).toBe(false);
    });

    it('should return true after setting loaded to true', () => {
      setAllNotesLoaded('user-1', true);
      expect(isAllNotesLoaded('user-1')).toBe(true);
    });

    it('should return false after setting loaded to false', () => {
      setAllNotesLoaded('user-1', true);
      setAllNotesLoaded('user-1', false);
      expect(isAllNotesLoaded('user-1')).toBe(false);
    });

    it('should isolate keys per user', () => {
      setAllNotesLoaded('user-1', true);
      expect(isAllNotesLoaded('user-2')).toBe(false);
    });
  });

  describe('getCachedNotes / setCachedNotes', () => {
    it('should return null when no cache exists', () => {
      expect(getCachedNotes('user-1')).toBeNull();
    });

    it('should return cached notes within TTL', () => {
      const notes = [makeNote(), makeNote({ id: 'note-2', title: 'Second' })];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      const result = getCachedNotes('user-1');
      expect(result).toEqual(notes);
    });

    it('should return null when cache is expired (TTL exceeded)', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);

      setCachedNotes('user-1', [makeNote()] as ReturnType<typeof makeNote>[]);

      // Advance past 30-minute TTL
      const expired = now + 30 * 60 * 1000 + 1;
      vi.spyOn(Date, 'now').mockReturnValue(expired);

      expect(getCachedNotes('user-1')).toBeNull();
    });

    it('should return notes when still within TTL', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);

      const notes = [makeNote()];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      // Just under 30 minutes
      vi.spyOn(Date, 'now').mockReturnValue(now + 30 * 60 * 1000 - 1);

      expect(getCachedNotes('user-1')).toEqual(notes);
    });

    it('should isolate cache per user', () => {
      setCachedNotes('user-1', [makeNote({ id: 'a' })] as ReturnType<typeof makeNote>[]);
      setCachedNotes('user-2', [makeNote({ id: 'b' })] as ReturnType<typeof makeNote>[]);

      const u1 = getCachedNotes('user-1');
      const u2 = getCachedNotes('user-2');
      expect(u1?.[0].id).toBe('a');
      expect(u2?.[0].id).toBe('b');
    });

    it('should clear the all-loaded flag when the cache expires', () => {
      const now = 1_000_000;
      vi.spyOn(Date, 'now').mockReturnValue(now);
      setCachedNotes('user-1', [makeNote()] as ReturnType<typeof makeNote>[]);
      setAllNotesLoaded('user-1', true);

      vi.spyOn(Date, 'now').mockReturnValue(now + 30 * 60 * 1000 + 1);

      expect(getCachedNotes('user-1')).toBeNull();
      expect(isAllNotesLoaded('user-1')).toBe(false);
    });
  });

  describe('clearNotesCache', () => {
    it('should remove all cache keys for a user', () => {
      setCachedNotes('user-1', [makeNote()] as ReturnType<typeof makeNote>[]);
      setAllNotesLoaded('user-1', true);

      clearNotesCache('user-1');

      expect(getCachedNotes('user-1')).toBeNull();
      expect(isAllNotesLoaded('user-1')).toBe(false);
    });

    it('should not affect other users', () => {
      setCachedNotes('user-1', [makeNote({ id: 'a' })] as ReturnType<typeof makeNote>[]);
      setCachedNotes('user-2', [makeNote({ id: 'b' })] as ReturnType<typeof makeNote>[]);

      clearNotesCache('user-1');

      expect(getCachedNotes('user-1')).toBeNull();
      expect(getCachedNotes('user-2')).not.toBeNull();
    });
  });

  describe('updateCachedNote', () => {
    it('should update a specific note in the cache', () => {
      const notes = [
        makeNote({ id: 'n1', title: 'Original' }),
        makeNote({ id: 'n2', title: 'Other' }),
      ];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      updateCachedNote('user-1', 'n1', { title: 'Updated' });

      const cached = getCachedNotes('user-1');
      expect(cached?.[0].title).toBe('Updated');
      expect(cached?.[1].title).toBe('Other');
    });

    it('should be a no-op if no cache exists', () => {
      expect(() => updateCachedNote('user-1', 'n1', { title: 'X' })).not.toThrow();
      expect(getCachedNotes('user-1')).toBeNull();
    });

    it('should leave notes unchanged if noteId does not match', () => {
      const notes = [makeNote({ id: 'n1', title: 'Original' })];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      updateCachedNote('user-1', 'nonexistent', { title: 'Updated' });

      const cached = getCachedNotes('user-1');
      expect(cached?.[0].title).toBe('Original');
    });
  });

  describe('addNoteToCache', () => {
    it('should prepend a note to the cache', () => {
      const existing = [makeNote({ id: 'n1' })];
      setCachedNotes('user-1', existing as ReturnType<typeof makeNote>[]);

      const newNote = makeNote({ id: 'n2', title: 'New Note' });
      addNoteToCache('user-1', newNote as ReturnType<typeof makeNote>);

      const cached = getCachedNotes('user-1');
      expect(cached).toHaveLength(2);
      expect(cached?.[0].id).toBe('n2');
      expect(cached?.[1].id).toBe('n1');
    });

    it('should be a no-op if no cache exists', () => {
      const newNote = makeNote({ id: 'n2' });
      expect(() => addNoteToCache('user-1', newNote as ReturnType<typeof makeNote>)).not.toThrow();
      expect(getCachedNotes('user-1')).toBeNull();
    });
  });

  describe('removeNoteFromCache', () => {
    it('should remove a note by id', () => {
      const notes = [
        makeNote({ id: 'n1' }),
        makeNote({ id: 'n2' }),
        makeNote({ id: 'n3' }),
      ];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      removeNoteFromCache('user-1', 'n2');

      const cached = getCachedNotes('user-1');
      expect(cached).toHaveLength(2);
      expect(cached?.map(n => n.id)).toEqual(['n1', 'n3']);
    });

    it('should be a no-op if no cache exists', () => {
      expect(() => removeNoteFromCache('user-1', 'n1')).not.toThrow();
      expect(getCachedNotes('user-1')).toBeNull();
    });

    it('should leave cache unchanged if noteId not found', () => {
      const notes = [makeNote({ id: 'n1' })];
      setCachedNotes('user-1', notes as ReturnType<typeof makeNote>[]);

      removeNoteFromCache('user-1', 'nonexistent');

      const cached = getCachedNotes('user-1');
      expect(cached).toHaveLength(1);
    });
  });
});
