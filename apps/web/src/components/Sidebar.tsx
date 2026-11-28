/**
 * @file Sidebar.tsx
 * @description Note list sidebar that supports search, filtering by label,
 * sorting, pagination (load-more / load-all), pinned notes, and mobile
 * close behaviour.  All search and filtering is performed client-side using a
 * pre-computed search-index cache because note content is encrypted and cannot
 * be matched server-side.
 *
 * Key exports:
 * - `Sidebar` (default, memoised) — responsive note list with header and filters
 *
 * Related modules:
 * - `./sidebar/SidebarHeader` — search input and collapse/full-screen controls
 * - `./sidebar/SidebarFilters` — label filter and sort-order controls
 * - `./sidebar/SidebarNoteList` — virtualised list of note items
 * - `@/lib/searchCache` — `notesSearchCache` for incremental search index
 * - `@/hooks/useDebounce` — debounces the search query before filtering
 */

import { useState, useEffect, useMemo, useCallback, memo, RefObject } from 'react';
import { Note } from '@/hooks/useNotes';
import { cn } from '@/lib/utils';
import { useDebounce } from '@/hooks/useDebounce';
import SidebarHeader from './sidebar/SidebarHeader';
import SidebarFilters from './sidebar/SidebarFilters';
import SidebarNoteList from './sidebar/SidebarNoteList';

/** Debounce delay (ms) applied to the search query before re-filtering. */
const SEARCH_DEBOUNCE_MS = 300;

/** Props for {@link Sidebar}. */
interface SidebarProps {
  /** All notes currently loaded in memory. */
  notes: Note[];
  /** ID of the note currently open in the editor, or `null` if none. */
  activeNoteId: string | null;
  /** Called when the user selects a note from the list. */
  onNoteSelect: (id: string) => void;
  /** Reserved for future use — not currently rendered by Sidebar. */
  _onCreateNote?: () => void;
  /** Called when the user deletes a note via the context menu. */
  onDeleteNote: (id: string) => void;
  /** Called when the user toggles a note's pinned state. */
  onTogglePinned: (id: string) => void;
  /** Whether the sidebar is in collapsed (icon-only) mode. */
  isCollapsed: boolean;
  /** Current search query string (controlled by parent). */
  searchQuery: string;
  /** Setter for the search query (controlled by parent). */
  setSearchQuery: (query: string) => void;
  /** Whether the app is in dark mode (forwarded to child components). */
  isDarkMode: boolean;
  /** Whether the editor is in full-screen mode. */
  isFullScreen: boolean;
  /** Setter for the full-screen state. */
  setIsFullScreen: (value: boolean) => void;
  /** Whether there are additional notes to load from the server. */
  hasMore: boolean;
  /** Whether a paginated load is currently in progress. */
  isLoadingMore: boolean;
  /** Called to load the next page of notes. */
  onLoadMore: () => void;
  /** Async search notes function. */
  searchNotes?: (query: string) => Promise<Note[]>;
  /** Reserved for future use — not currently rendered by Sidebar. */
  isMobile?: boolean;
  /** Called to close the mobile sidebar drawer. */
  onCloseMobileSidebar?: () => void;
  /** Ref forwarded to the search input for programmatic focus. */
  searchInputRef?: RefObject<HTMLInputElement>;
}

/**
 * Note list sidebar with search, label filtering, and sort controls.
 *
 * When a search query or label filter is active, `onLoadAll` is triggered to
 * ensure the full note list is loaded client-side (required because note content
 * is encrypted and cannot be matched server-side).
 *
 * Filtering uses a pre-computed `notesSearchCache` that updates incrementally on
 * each render to avoid re-processing the entire list from scratch.
 *
 * The component is wrapped in `memo` to prevent unnecessary re-renders when the
 * parent re-renders but the note list has not changed.
 *
 * @param props - See {@link SidebarProps}.
 */
const Sidebar = ({
  notes,
  activeNoteId,
  onNoteSelect,
  _onCreateNote,
  onDeleteNote,
  onTogglePinned,
  isCollapsed,
  searchQuery,
  setSearchQuery,
  isDarkMode,
  isFullScreen,
  setIsFullScreen,
  hasMore,
  isLoadingMore,
  onLoadMore,
  searchNotes,
  isMobile = false,
  onCloseMobileSidebar,
  searchInputRef
}: SidebarProps) => {
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'alphabetical' | 'reverseAlphabetical'>('newest');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [isSearchLoading, setIsSearchLoading] = useState<boolean>(false);

  const debouncedSearchQuery = useDebounce(searchQuery, SEARCH_DEBOUNCE_MS);

  const hasActiveSearch = debouncedSearchQuery.trim() !== '' || selectedLabel !== null;

  const [asyncSearchResults, setAsyncSearchResults] = useState<Note[] | null>(null);

  // Load via searchNotes when searching
  useEffect(() => {
    const hasSearchOrFilter = debouncedSearchQuery.trim() !== '' || selectedLabel !== null;
    if (hasSearchOrFilter && searchNotes) {
      let isActive = true;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setIsSearchLoading(true);
      searchNotes(debouncedSearchQuery).then(results => {
        if (!isActive) return;

        // Final label filter inside the async response handler
        let finalResults = results;
        if (selectedLabel) {
          finalResults = finalResults.filter(n => n.labels && n.labels.includes(selectedLabel));
        }

        setAsyncSearchResults(finalResults);
        setIsSearchLoading(false);
      }).catch(err => {
        if (!isActive) return;
        if (import.meta.env.DEV) {
          console.log("[ERROR]", "Search error", err);
        }
        setIsSearchLoading(false);
      });

      return () => { isActive = false; };
    } else {
      setAsyncSearchResults(null);
    }
  }, [debouncedSearchQuery, selectedLabel, searchNotes]);

  // Client-side filtering replaced by asyncSearchResults or default notes array.
  // When an async search is active, we render directly from that result.
  const searchFilteredNotes = useMemo(() => {
    if (asyncSearchResults !== null) {
      return asyncSearchResults;
    }
    return notes;
  }, [notes, asyncSearchResults]);

  // Apply sorting
  const sortedNotes = useMemo(() => {
    const notesToSort = hasActiveSearch ? searchFilteredNotes : notes;

    return [...notesToSort].sort((a, b) => {
      // First sort by pinned status
      if (a.pinned && !b.pinned) return -1;
      if (!a.pinned && b.pinned) return 1;

      // Then apply the selected sort order
      switch (sortOrder) {
        case 'newest':
          return b.timestamp - a.timestamp;
        case 'oldest':
          return a.timestamp - b.timestamp;
        case 'alphabetical':
          return a.title.localeCompare(b.title);
        case 'reverseAlphabetical':
          return b.title.localeCompare(a.title);
        default:
          return b.timestamp - a.timestamp;
      }
    });
  }, [hasActiveSearch, searchFilteredNotes, notes, sortOrder]);

  const handleLabelClick = useCallback((label: string) => {
    setSelectedLabel(prev => prev === label ? null : label);
  }, []);

  const clearLabelFilter = useCallback(() => {
    setSelectedLabel(null);
  }, []);

  return (
    <div
      data-tour="sidebar"
      className={cn(
        "flex flex-col h-screen border-r transition-all",
        isCollapsed ? "w-10" : "w-64",
        isDarkMode
          ? "bg-sidebar text-sidebar-foreground border-sidebar-border"
          : "bg-white text-black border-gray-200"
      )}>
      <SidebarHeader
        ref={searchInputRef}
        isCollapsed={isCollapsed}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        showFilters={showFilters}
        setShowFilters={setShowFilters}
        isDarkMode={isDarkMode}
        isFullScreen={isFullScreen}
        setIsFullScreen={setIsFullScreen}
        isMobile={isMobile}
        onCloseMobileSidebar={onCloseMobileSidebar}
      />

      <SidebarFilters
        isCollapsed={isCollapsed}
        selectedLabel={selectedLabel}
        clearLabelFilter={clearLabelFilter}
        showFilters={showFilters}
        sortOrder={sortOrder}
        setSortOrder={setSortOrder}
        isDarkMode={isDarkMode}
      />

      <SidebarNoteList
        isCollapsed={isCollapsed}
        sortedNotes={sortedNotes}
        activeNoteId={activeNoteId}
        onNoteSelect={onNoteSelect}
        onDeleteNote={onDeleteNote}
        onTogglePinned={onTogglePinned}
        selectedLabel={selectedLabel}
        searchQuery={searchQuery}
        handleLabelClick={handleLabelClick}
        isDarkMode={isDarkMode}
        hasMore={hasActiveSearch ? false : hasMore}
        isLoadingMore={hasActiveSearch ? isSearchLoading : isLoadingMore}
        onLoadMore={onLoadMore}
        isSearchLoading={isSearchLoading}
      />
    </div>
  );
};

export default memo(Sidebar);
