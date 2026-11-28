import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/hooks/useNotes', () => ({}));

import { notesSearchCache } from '@/lib/searchCache';

const makeNote = (overrides: Record<string, unknown> = {}) => ({
  id: 'note-1',
  title: 'Test Note',
  content: 'Some content',
  timestamp: 1000,
  pinned: false,
  ...overrides,
});

describe('notesSearchCache', () => {
  beforeEach(() => {
    notesSearchCache.clear();
  });

  describe('updateIndex', () => {
    it('should build index without errors', () => {
      const notes = [makeNote(), makeNote({ id: 'note-2', title: 'Second' })];
      expect(() => notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[])).not.toThrow();
    });

    it('should skip recomputation for unchanged notes (same timestamp)', () => {
      const notes = [makeNote({ id: 'n1', timestamp: 100 })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      // Calling again with same timestamp should be a no-op internally
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      // Verify filtering still works (index intact)
      const result = notesSearchCache.filterNotes(
        notes as ReturnType<typeof makeNote>[],
        'Test',
        null,
      );
      expect(result).toHaveLength(1);
    });

    it('should recompute index when a note timestamp changes', () => {
      const notes = [makeNote({ id: 'n1', title: 'Old Title', timestamp: 100 })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const updatedNotes = [makeNote({ id: 'n1', title: 'New Title', timestamp: 200 })];
      notesSearchCache.updateIndex(updatedNotes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(
        updatedNotes as ReturnType<typeof makeNote>[],
        'New Title',
        null,
      );
      expect(result).toHaveLength(1);
    });

    it('should detect removed notes and invalidate cache', () => {
      const notes = [
        makeNote({ id: 'n1' }),
        makeNote({ id: 'n2' }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      // Cache a filter result
      notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'Test', null);

      // Remove one note
      const reduced = [makeNote({ id: 'n1' })];
      notesSearchCache.updateIndex(reduced as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(
        reduced as ReturnType<typeof makeNote>[],
        'Test',
        null,
      );
      expect(result).toHaveLength(1);
    });
  });

  describe('filterNotes', () => {
    it('should return all notes when query and label are empty', () => {
      const notes = [
        makeNote({ id: 'n1' }),
        makeNote({ id: 'n2' }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], '', null);
      expect(result).toHaveLength(2);
    });

    it('should filter by title match', () => {
      const notes = [
        makeNote({ id: 'n1', title: 'React Hooks' }),
        makeNote({ id: 'n2', title: 'Vue Components' }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'React', null);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('n1');
    });

    it('should filter by content match', () => {
      const notes = [
        makeNote({ id: 'n1', content: 'Learn about API design' }),
        makeNote({ id: 'n2', content: 'CSS grid layout' }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'API', null);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('n1');
    });

    it('should be case-insensitive', () => {
      const notes = [makeNote({ id: 'n1', title: 'TypeScript Guide' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'typescript', null);
      expect(result).toHaveLength(1);
    });

    it('should filter by label', () => {
      const notes = [
        makeNote({ id: 'n1', labels: ['work', 'urgent'] }),
        makeNote({ id: 'n2', labels: ['personal'] }),
        makeNote({ id: 'n3' }), // no labels
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], '', 'work');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('n1');
    });

    it('should filter by both query and label', () => {
      const notes = [
        makeNote({ id: 'n1', title: 'React Hooks', labels: ['dev'] }),
        makeNote({ id: 'n2', title: 'React Patterns', labels: ['reading'] }),
        makeNote({ id: 'n3', title: 'Vue Setup', labels: ['dev'] }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'React', 'dev');
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('n1');
    });

    it('should return cached results on repeated identical query', () => {
      const notes = [makeNote({ id: 'n1', title: 'Cached Result' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const first = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'Cached', null);
      const second = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'Cached', null);

      expect(first).toEqual(second);
    });

    it('should use progressive filtering for longer queries', () => {
      const notes = [
        makeNote({ id: 'n1', title: 'API design patterns' }),
        makeNote({ id: 'n2', title: 'Application layer' }),
        makeNote({ id: 'n3', title: 'CSS tips' }),
      ];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      // First search for "ap" — matches n1 (api) and n2 (application)
      const apResult = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'ap', null);
      expect(apResult).toHaveLength(2);

      // Then search for "api" — should narrow from "ap" cached results
      const apiResult = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'api', null);
      expect(apiResult).toHaveLength(1);
      expect(apiResult[0].id).toBe('n1');
    });

    it('should trim whitespace from query', () => {
      const notes = [makeNote({ id: 'n1', title: 'Trimmed' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], '  Trimmed  ', null);
      expect(result).toHaveLength(1);
    });

    it('should evict oldest entry when exceeding MAX_RESULTS_ENTRIES', () => {
      const notes = [makeNote({ id: 'n1', title: 'test', content: 'test' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      // Fill cache with 50 entries
      for (let i = 0; i < 50; i++) {
        notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], `query${i}`, null);
      }

      // Adding one more should not throw
      expect(() =>
        notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'overflow', null),
      ).not.toThrow();
    });
  });

  describe('clear', () => {
    it('should reset all caches', () => {
      const notes = [makeNote({ id: 'n1', title: 'Clearable' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);
      notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'Clearable', null);

      notesSearchCache.clear();

      // After clear, filtering without updateIndex still works (fallback path)
      const result = notesSearchCache.filterNotes(notes as ReturnType<typeof makeNote>[], 'Clearable', null);
      expect(result).toHaveLength(1);
    });

    it('should allow fresh index rebuild after clear', () => {
      const notes = [makeNote({ id: 'n1', title: 'First' })];
      notesSearchCache.updateIndex(notes as ReturnType<typeof makeNote>[]);

      notesSearchCache.clear();

      const newNotes = [makeNote({ id: 'n2', title: 'Second' })];
      notesSearchCache.updateIndex(newNotes as ReturnType<typeof makeNote>[]);

      const result = notesSearchCache.filterNotes(newNotes as ReturnType<typeof makeNote>[], 'Second', null);
      expect(result).toHaveLength(1);
      expect(result[0].id).toBe('n2');
    });
  });
});
