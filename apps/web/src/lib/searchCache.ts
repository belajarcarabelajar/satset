import type { Note } from '@/hooks/useNotes';

interface SearchIndexEntry {
  title: string;
  content: string;
  labels: string[];
  titleLower: string;
  contentLower: string;
  labelsLower: string[];
  timestamp: number;
}

const indexEntry = (note: Note): SearchIndexEntry => {
  const labels = note.labels ?? [];
  return {
    title: note.title,
    content: note.content,
    labels,
    titleLower: note.title.toLowerCase(),
    contentLower: note.content.toLowerCase(),
    labelsLower: labels.map(label => label.toLowerCase()),
    timestamp: note.timestamp,
  };
};

// Decryption changes a note's text without touching its timestamp (content
// loaded when the note is opened, or "[Unreadable]" replaced after unlock), so
// the timestamp alone cannot tell that an entry is stale.
const isCurrent = (entry: SearchIndexEntry, note: Note): boolean => {
  const labels = note.labels ?? [];
  return entry.timestamp === note.timestamp &&
    entry.title === note.title &&
    entry.content === note.content &&
    entry.labels.length === labels.length &&
    entry.labels.every((label, i) => label === labels[i]);
};

const matchesQuery = (entry: SearchIndexEntry, queryLower: string): boolean =>
  entry.titleLower.includes(queryLower) ||
  entry.contentLower.includes(queryLower) ||
  entry.labelsLower.some(label => label.includes(queryLower));

/**
 * In-memory search over notes that are already decrypted on this device.
 * Notes are end-to-end encrypted, so the server cannot search them and the
 * search term is never sent anywhere.
 *
 * Layer 1: Search Index
 * Pre-computes .toLowerCase() for all note titles, content and labels,
 * incrementally updating only entries whose text or timestamp changed.
 * Avoids repeated O(n × string_length) toLowerCase() calls on every keystroke.
 *
 * Layer 2: Results Cache
 * Stores filtered note IDs per query+label combination.
 * Supports progressive filtering: typing "api" after "ap" narrows from the
 * cached "ap" results (e.g. 20 notes) instead of scanning all 500+ notes.
 * Automatically invalidates when the search index changes.
 */
class NotesSearchCache {
  private searchIndex = new Map<string, SearchIndexEntry>();
  private resultsCache = new Map<string, string[]>();
  private notesVersion = 0;
  private resultsCacheVersion = 0;
  private static readonly MAX_RESULTS_ENTRIES = 50;

  /**
   * Incrementally update the search index when notes change.
   * Only re-computes lowercase for notes whose text or timestamp changed.
   * Cheap no-op when nothing has changed.
   */
  updateIndex(notes: Note[]): void {
    const newIndex = new Map<string, SearchIndexEntry>();
    let changed = false;

    for (const note of notes) {
      const existing = this.searchIndex.get(note.id);
      if (existing && isCurrent(existing, note)) {
        newIndex.set(note.id, existing);
      } else {
        newIndex.set(note.id, indexEntry(note));
        changed = true;
      }
    }

    // Check for removed notes (size difference)
    if (!changed && newIndex.size === this.searchIndex.size) {
      return; // Nothing changed, skip cache invalidation
    }

    this.searchIndex = newIndex;
    this.notesVersion++;
    // Invalidate results cache when index changes
    this.resultsCache.clear();
    this.resultsCacheVersion = this.notesVersion;
  }

  /**
   * Filter notes by query and label with caching + progressive filtering.
   *
   * Performance characteristics:
   * - Exact cache hit: O(n) array filter by Set lookup (fast)
   * - Progressive hit: O(m) where m < n (subset from shorter query)
   * - Cache miss: O(n) with pre-computed lowercase (no toLowerCase() calls)
   */
  filterNotes(
    notes: Note[],
    query: string,
    selectedLabel: string | null
  ): Note[] {
    const trimmedQuery = query.trim();
    const cacheKey = `${trimmedQuery}|${selectedLabel ?? ''}`;

    // --- Exact cache hit: return immediately ---
    const cachedIds = this.resultsCache.get(cacheKey);
    if (cachedIds && this.resultsCacheVersion === this.notesVersion) {
      const idSet = new Set(cachedIds);
      return notes.filter(n => idSet.has(n.id));
    }

    // --- Progressive filtering: narrow from a shorter (prefix) query if cached ---
    // Only attempt for queries longer than 1 character, because single-char queries
    // typically match too many notes to benefit from progressive narrowing.
    let baseNotes = notes;
    if (trimmedQuery.length > 1) {
      const shorterQuery = trimmedQuery.slice(0, -1);
      const shorterKey = `${shorterQuery}|${selectedLabel ?? ''}`;
      const shorterCached = this.resultsCache.get(shorterKey);
      if (shorterCached && this.resultsCacheVersion === this.notesVersion) {
        const shorterIdSet = new Set(shorterCached);
        baseNotes = notes.filter(n => shorterIdSet.has(n.id));
      }
    }

    let filtered = baseNotes;

    // Filter by search query using pre-computed lowercase index
    if (trimmedQuery) {
      const queryLower = trimmedQuery.toLowerCase();
      filtered = filtered.filter(note =>
        // Fallback if not indexed (shouldn't happen if updateIndex was called)
        matchesQuery(this.searchIndex.get(note.id) ?? indexEntry(note), queryLower)
      );
    }

    // Filter by label
    if (selectedLabel) {
      filtered = filtered.filter(note =>
        note.labels && note.labels.includes(selectedLabel)
      );
    }

    // Store result IDs in cache (IDs only — lightweight)
    if (this.resultsCache.size >= NotesSearchCache.MAX_RESULTS_ENTRIES) {
      // Evict oldest entry (FIFO)
      const firstKey = this.resultsCache.keys().next().value;
      if (firstKey !== undefined) this.resultsCache.delete(firstKey);
    }
    this.resultsCache.set(cacheKey, filtered.map(n => n.id));

    return filtered;
  }

  /** Clear all caches (e.g., on logout or user switch) */
  clear() {
    this.searchIndex.clear();
    this.resultsCache.clear();
    this.notesVersion = 0;
    this.resultsCacheVersion = 0;
  }
}

// Singleton instance — survives component remounts within the same session
export const notesSearchCache = new NotesSearchCache();
