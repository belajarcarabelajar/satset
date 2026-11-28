/**
 * @file SidebarNoteList.tsx
 * @description Virtualised, infinite-scroll list of notes displayed in the
 * sidebar. Uses {@link useVirtualizer} from `@tanstack/react-virtual` for
 * efficient DOM recycling and an `IntersectionObserver` sentinel element to
 * trigger pagination when the user scrolls near the bottom.
 *
 * A delete confirmation dialog ({@link AlertDialog}) is owned by this component
 * so that {@link SidebarNoteItem} can remain a pure presentational row and
 * simply request deletion by ID.
 *
 * @module components/sidebar
 */

import { Note } from '@/hooks/useNotes';
import SidebarNoteItem from './SidebarNoteItem';
import { useEffect, useRef, memo, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Loader2 } from 'lucide-react';
import { getSidebarStyles } from './sidebarStyles';
import { useVirtualizer } from '@tanstack/react-virtual';

/** Props for the {@link SidebarNoteList} component. */
interface SidebarNoteListProps {
  /** When true the sidebar is collapsed and an empty placeholder is shown. */
  isCollapsed: boolean;
  /** Pre-sorted array of notes to render. */
  sortedNotes: Note[];
  /** ID of the currently active/open note. */
  activeNoteId: string | null;
  /** Called when the user selects a note. */
  onNoteSelect: (id: string) => void;
  /** Called after the user confirms deletion in the alert dialog. */
  onDeleteNote: (id: string) => void;
  /** Called when the user toggles the pin state of a note. */
  onTogglePinned: (id: string) => void;
  /** The currently active label filter. */
  selectedLabel: string | null;
  /** Current search query forwarded to each {@link SidebarNoteItem}. */
  searchQuery: string;
  /** Called when a label badge is clicked in a child item. */
  handleLabelClick: (label: string) => void;
  /** Whether dark mode is active; drives theming. */
  isDarkMode: boolean;
  /** Whether there are more notes to load via pagination. */
  hasMore: boolean;
  /** Whether the next page is currently being fetched. */
  isLoadingMore: boolean;
  /** Called by the IntersectionObserver sentinel to load the next page. */
  onLoadMore: () => void;
  /** When true a spinner is shown while a search query is being resolved. */
  isSearchLoading?: boolean;
}

/**
 * SidebarNoteList renders a virtualised, infinite-scroll list of notes.
 *
 * Key implementation details:
 * - Uses `@tanstack/react-virtual` for DOM recycling with dynamic measurement.
 * - An `IntersectionObserver` on a sentinel `div` at the bottom triggers
 *   `onLoadMore` when scrolled into view, with a 100 px root margin for
 *   prefetch-style pagination.
 * - Refs (`hasMoreRef`, `isLoadingMoreRef`, `onLoadMoreRef`) keep the observer
 *   callback stable without needing to be recreated on every prop change.
 * - Delete is deferred through a local `deleteTargetId` state so an
 *   `AlertDialog` confirmation is shown before the actual delete occurs.
 */
const SidebarNoteList = memo(({
  isCollapsed,
  sortedNotes,
  activeNoteId,
  onNoteSelect,
  onDeleteNote,
  onTogglePinned,
  selectedLabel,
  searchQuery,
  handleLabelClick,
  isDarkMode,
  hasMore,
  isLoadingMore,
  onLoadMore,
  isSearchLoading = false
}: SidebarNoteListProps) => {
  const styles = getSidebarStyles(isDarkMode);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  const hasMoreRef = useRef(hasMore);
  const isLoadingMoreRef = useRef(isLoadingMore);
  const onLoadMoreRef = useRef(onLoadMore);

  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  useEffect(() => {
    hasMoreRef.current = hasMore;
  }, [hasMore]);

  useEffect(() => {
    isLoadingMoreRef.current = isLoadingMore;
  }, [isLoadingMore]);

  useEffect(() => {
    onLoadMoreRef.current = onLoadMore;
  }, [onLoadMore]);

  // Initialize virtualizer with dynamic measurement.
  // getItemKey uses stable note.id to prevent unnecessary re-renders and
  // DOM recycling issues when the list order changes (e.g. after pin/unpin).
  // eslint-disable-next-line react-hooks/incompatible-library
  const rowVirtualizer = useVirtualizer({
    count: sortedNotes.length,
    getScrollElement: () => scrollContainerRef.current,
    estimateSize: () => 140,
    overscan: 5,
    getItemKey: (index) => sortedNotes[index]?.id ?? index,
  });

  useEffect(() => {
    if (!loadMoreRef.current || !scrollContainerRef.current || isCollapsed) return;

    if (observerRef.current) {
      observerRef.current.disconnect();
    }

    observerRef.current = new IntersectionObserver(
      (entries) => {
        const firstEntry = entries[0];
        if (firstEntry.isIntersecting && hasMoreRef.current && !isLoadingMoreRef.current) {
          onLoadMoreRef.current();
        }
      },
      {
        root: scrollContainerRef.current,
        threshold: 0.1,
        // 100px margin triggers the callback before the sentinel enters the
        // viewport, allowing the next page to prefetch and avoid scroll jank.
        rootMargin: '100px'
      }
    );
    observerRef.current.observe(loadMoreRef.current);

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
      }
    };
  }, [isCollapsed, sortedNotes.length, hasMore]);

  if (isCollapsed) {
    return (
      <div className="flex flex-col items-center pt-2">
        {/* Collapsed sidebar content */}
      </div>
    );
  }

  return (
    <div ref={scrollContainerRef} data-tour="sidebar-note-list" className="overflow-auto flex-1">
      {isSearchLoading && searchQuery.trim() ? (
        <div className="py-6 flex justify-center">
          <Loader2
            className={`w-5 h-5 animate-spin ${styles.spinner}`}
          />
        </div>
      ) : sortedNotes.length === 0 ? (
        <div className={`p-4 text-center ${styles.spinner}`}>
          {selectedLabel
            ? `No notes with label "${selectedLabel}"`
            : searchQuery.trim()
              ? "No notes found"
              : "No notes yet"
          }
        </div>
      ) : (
        <>
          {/* Virtual scrolling container */}
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: '100%',
              position: 'relative',
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualItem) => {
              const note = sortedNotes[virtualItem.index];
              // Safety check: ensure note exists before rendering
              if (!note) return null;

              return (
                <div
                  key={note.id}
                  ref={rowVirtualizer.measureElement}
                  data-index={virtualItem.index}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                >
                  <SidebarNoteItem
                    note={note}
                    activeNoteId={activeNoteId}
                    onNoteSelect={onNoteSelect}
                    onDeleteNote={setDeleteTargetId}
                    onTogglePinned={onTogglePinned}
                    selectedLabel={selectedLabel}
                    searchQuery={searchQuery}
                    handleLabelClick={handleLabelClick}
                    isDarkMode={isDarkMode}
                  />
                </div>
              );
            })}
          </div>

          {/* Infinite scroll trigger */}
          {hasMore && (
            <div ref={loadMoreRef} className="py-4 flex justify-center min-h-[40px]">
              {isLoadingMore && (
                <Loader2
                  className={`w-5 h-5 animate-spin ${styles.spinner}`}
                />
              )}
            </div>
          )}
        </>
      )}

      <AlertDialog
        open={!!deleteTargetId}
        onOpenChange={(open) => { if (!open) setDeleteTargetId(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete your note.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTargetId) {
                  const idToDelete = deleteTargetId;
                  setDeleteTargetId(null);
                  requestAnimationFrame(() => {
                    onDeleteNote(idToDelete);
                  });
                }
              }}
              className="bg-red-500 hover:bg-red-600 focus:ring-red-500"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
});

SidebarNoteList.displayName = 'SidebarNoteList';

export default SidebarNoteList;
