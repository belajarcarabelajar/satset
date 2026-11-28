/**
 * @file TitleEditor.tsx
 * @description Inline note title editor displayed in the note editor toolbar.
 * Renders the title as a clickable `<h1>` in view mode, and switches to a
 * single-line auto-resizing `<textarea>` (capped at ~2 lines / 64 px) in
 * edit mode when clicked.
 *
 * Saves via `onUpdateNote` on blur or Enter; reverts to the server-side title
 * and exits edit mode on Escape.
 *
 * @module components/note-editor
 */

import { useState } from 'react';
import { Note } from '@/hooks/useNotes';
import { useIsMobile } from '@/hooks/use-mobile';
import { useViewport } from '@/hooks/use-viewport';

/** Props for the {@link TitleEditor} component. */
interface TitleEditorProps {
  /** The note whose title is being edited. */
  note: Note;
  /** Controlled title value displayed in the input. */
  title: string;
  /** Updates the local title state in the parent. */
  setTitle: (title: string) => void;
  /** Whether an AI title is currently being generated (unused in rendering,
   *  kept for API surface consistency with the toolbar). */
  isGeneratingTitle: boolean;
  /** Triggers AI title generation (unused here, forwarded by toolbar). */
  handleTitleGeneration: () => void;
  /** Persists partial note updates when the title is confirmed. */
  onUpdateNote: (id: string, updates: Partial<Note>) => void;
}

/**
 * TitleEditor renders the note title inline in the toolbar.
 * In view mode it is a clickable heading; in edit mode it becomes an
 * auto-resizing textarea that saves on blur or Enter.
 */
const TitleEditor = ({
  note,
  title,
  setTitle,
  onUpdateNote
}: TitleEditorProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const isMobile = useIsMobile();
  const { isTablet } = useViewport();

  const handleTitleClick = () => {
    setIsEditing(true);
  };

  const handleTitleBlur = () => {
    setIsEditing(false);
    onUpdateNote(note.id, { title });
  };

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleTitleBlur();
    }
    if (e.key === 'Escape') {
      setTitle(note.title);
      setIsEditing(false);
    }
  };

  return (
    <div className="flex items-center gap-2 flex-1 min-w-0">
      {isEditing ? (
        <textarea
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleTitleBlur}
          onKeyDown={handleTitleKeyDown}
          className="flex-1 text-lg font-semibold bg-transparent border-none outline-hidden min-w-0 text-black dark:text-white resize-none overflow-hidden"
          autoFocus
          rows={1}
          style={{ minHeight: '32px' }}
          ref={(el) => {
            if (el) {
              el.style.height = 'auto';
              // Cap at ~2 lines (around ~60px)
              el.style.height = `${Math.min(el.scrollHeight, 64)}px`;
            }
          }}
        />
      ) : (
        <h1
          onClick={handleTitleClick}
          className={`text-lg font-semibold cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-800 py-1 rounded flex-1 min-w-0 text-black dark:text-white ${isMobile || isTablet ? 'wrap-break-word whitespace-normal line-clamp-2' : 'truncate px-2'
            }`}
          title="Click to edit title"
        >
          {title || "Untitled Note"}
        </h1>
      )}
    </div>
  );
};

export default TitleEditor;
