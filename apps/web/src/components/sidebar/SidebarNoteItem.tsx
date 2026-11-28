/**
 * @file SidebarNoteItem.tsx
 * @description Single note row rendered inside the virtualised sidebar list.
 * Displays the note title (with search highlight), a content preview, the
 * last-modified date, label badges, and action buttons (pin/unpin, delete).
 *
 * The component is wrapped in a custom {@link React.memo} comparator that only
 * triggers a re-render when the visible note data or relevant UI state actually
 * changes, avoiding spurious re-renders of stable callback references.
 *
 * @module components/sidebar
 */

import { memo } from 'react';
import { Note, getFormattedDate } from '@/hooks/useNotes';
import { stripMarkdown } from '@/utils/markdownConverter';
import { cn } from '@/lib/utils';
import { getSidebarStyles } from './sidebarStyles';
import { HighlightText } from '@/components/ui/HighlightText';


/** Props for the {@link SidebarNoteItem} component. */
interface SidebarNoteItemProps {
  /** The note to render. */
  note: Note;
  /** ID of the currently selected/active note, used for active-state styling. */
  activeNoteId: string | null;
  /** Called when the user clicks the note row to open it. */
  onNoteSelect: (id: string) => void;
  /**
   * Called when the user clicks the delete button.
   * The parent ({@link SidebarNoteList}) intercepts this to show a confirmation
   * dialog before invoking the real delete handler.
   */
  onDeleteNote: (id: string) => void;
  /** Called when the user toggles the pin state of the note. */
  onTogglePinned: (id: string) => void;
  /** The currently active label filter, used to highlight the matching badge. */
  selectedLabel: string | null;
  /** Current search query, forwarded to {@link HighlightText} for highlighting. */
  searchQuery: string;
  /** Called when a label badge is clicked to apply a label filter. */
  handleLabelClick: (label: string) => void;
  /** Whether dark mode is active; drives theming via {@link getSidebarStyles}. */
  isDarkMode: boolean;
}

/**
 * SidebarNoteItem renders a single note row in the sidebar list.
 * It shows the note title, a two-line content preview (markdown stripped),
 * the last-modified date, and up to two label badges.
 * Action buttons for pin/unpin and delete are revealed inline.
 */
const SidebarNoteItem = ({
  note,
  activeNoteId,
  onNoteSelect,
  onDeleteNote,
  onTogglePinned,
  selectedLabel,
  searchQuery,
  handleLabelClick,
  isDarkMode
}: SidebarNoteItemProps) => {
  const styles = getSidebarStyles(isDarkMode);

  return (
    <div
      data-tour="sidebar-note-item"
      key={note.id}
      className={cn(
        "flex flex-col p-3 cursor-pointer border-b transition-colors",
        note.id === activeNoteId
          ? styles.activeBg
          : (isDarkMode ? "hover:bg-sidebar-accent" : "hover:bg-gray-50"),
        styles.border
      )}
      onClick={() => onNoteSelect(note.id)}
    >
      <div className="flex justify-between items-center mb-2">
        <h3 className={`font-medium truncate text-sm ${styles.text}`}>
          {note.pinned && <span className="mr-1 text-blue-400">📌</span>}
          <HighlightText
            text={note.title || "Untitled Note"}
            query={searchQuery}
          />
        </h3>
        <div className="flex gap-1 ml-2">
          <button
            data-tour="sidebar-pin-note"
            onClick={(e) => {
              e.stopPropagation();
              onTogglePinned(note.id);
            }}
            className={`text-xs p-1 rounded transition-colors ${isDarkMode
              ? 'hover:bg-sidebar-border text-sidebar-foreground'
              : 'hover:bg-gray-200 text-black'
              }`}
            aria-label={note.pinned ? "Unpin note" : "Pin note"}
          >
            {note.pinned ? "📌" : "○"}
          </button>
          <button
            data-tour="sidebar-delete-note"
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNote(note.id);
            }}
            className={`text-xs p-1 rounded transition-colors ${isDarkMode
              ? 'hover:bg-sidebar-border text-sidebar-foreground'
              : 'hover:bg-gray-200 text-black'
              }`}
            aria-label="Delete note"
          >
            🗑️
          </button>
        </div>
      </div>

      <p className={`text-xs mb-2 line-clamp-2 ${styles.textMuted}`}>
        <HighlightText
          text={
            note.contentLoaded === false
              ? "Encrypted content..."
              : (stripMarkdown(note.content) || "No content")
          }
          query={searchQuery}
        />
      </p>

      <div className={`text-xs mb-1 ${styles.textSubtle}`}>
        {getFormattedDate(note.timestamp)}
      </div>

      {note.labels && note.labels.length > 0 && (
        <div className="flex gap-1 flex-wrap">
          {note.labels.map((label, i) => (
            <button
              key={i}
              onClick={(e) => {
                e.stopPropagation();
                handleLabelClick(label);
              }}
              className={cn(
                "px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors cursor-pointer hover:opacity-80",
                selectedLabel === label
                  ? "bg-blue-500 text-white"
                  : styles.labelBadge
              )}
              title={`Filter by ${label}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// Custom memo comparison: only re-render when visible note data or UI state
// changes. Compares note fields that affect display (title, content preview,
// labels, pin state, timestamp) plus active/selected/search/theme context.
// Callbacks are excluded because they are stable refs from the parent.
export default memo(SidebarNoteItem, (prevProps, nextProps) => {
  return (
    prevProps.note.id === nextProps.note.id &&
    prevProps.note.pinned === nextProps.note.pinned &&
    prevProps.note.title === nextProps.note.title &&
    prevProps.note.content === nextProps.note.content &&
    prevProps.note.labels === nextProps.note.labels &&
    prevProps.note.timestamp === nextProps.note.timestamp &&
    prevProps.activeNoteId === nextProps.activeNoteId &&
    prevProps.selectedLabel === nextProps.selectedLabel &&
    prevProps.searchQuery === nextProps.searchQuery &&
    prevProps.isDarkMode === nextProps.isDarkMode
  );
});
