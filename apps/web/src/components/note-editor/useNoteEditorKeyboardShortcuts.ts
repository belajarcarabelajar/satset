/**
 * @file useNoteEditorKeyboardShortcuts.ts
 * @description Custom hook that registers global keyboard shortcuts for the
 * note editor. All shortcuts are registered on `window` and cleaned up on
 * unmount. The hook re-registers listeners whenever its dependencies change
 * to ensure callbacks always reference the latest state.
 *
 * **Keyboard shortcuts**
 * | Shortcut              | Action                          |
 * |----------------------|---------------------------------|
 * | Alt+A                | Toggle fullscreen               |
 * | Ctrl/⌘+M             | Create new note                 |
 * | Ctrl/⌘+Shift+M       | Toggle rich-text mode           |
 * | Ctrl/⌘+G             | Generate AI title               |
 * | Ctrl/⌘+O             | Open file import picker         |
 * | Ctrl/⌘+E             | Export current note             |
 * | Ctrl/⌘+D             | Delete current note             |
 * | Ctrl/⌘+L             | Generate AI labels              |
 * | Ctrl/⌘+Shift+L       | Toggle manual label input       |
 * | Escape               | Close label input (if open)     |
 *
 * @module components/note-editor
 */

import { useEffect } from 'react';
import { Note } from '@/hooks/useNotes';

/** Props accepted by the {@link useNoteEditorKeyboardShortcuts} hook. */
interface UseNoteEditorKeyboardShortcutsProps {
  /** Creates a new blank note (Ctrl+M). */
  onCreateNote: () => void;
  /** Triggers AI title generation (Ctrl+G). */
  handleTitleGeneration: () => void;
  /** Triggers AI label generation (Ctrl+L). */
  handleLabelGeneration: () => void;
  /** Exports the current note (Ctrl+E). */
  onExportNote: (note: Note) => void;
  /** Deletes the current note (Ctrl+D). */
  onDeleteNote: () => void;
  /** Toggles fullscreen mode (Alt+A). */
  setIsFullScreen: (value: boolean) => void;
  /** Current fullscreen state, used to compute the toggle target. */
  isFullScreen: boolean;
  /** Toggles dark/light mode. */
  toggleDarkMode: () => void;
  /** Shows or hides the manual label input (Ctrl+Shift+L / Escape). */
  setIsLabelInputVisible: (value: boolean) => void;
  /** Whether the label input is currently visible. */
  isLabelInputVisible: boolean;
  /** The currently active note (used as the argument to `onExportNote`). */
  note: Note;
  /** Toggles rich-text mode (Ctrl+Shift+M). */
  onToggleRichText: () => void;
}

/**
 * useNoteEditorKeyboardShortcuts registers all keyboard shortcuts for the
 * note editor on `window`. It cleans up the listener on unmount and
 * re-registers it whenever any of its dependency values change.
 *
 * @param props - See {@link UseNoteEditorKeyboardShortcutsProps} for the full
 *   list of action callbacks and state values.
 */
export const useNoteEditorKeyboardShortcuts = ({
  onCreateNote,
  handleTitleGeneration,
  handleLabelGeneration,
  onExportNote,
  onDeleteNote,
  setIsFullScreen,
  isFullScreen,
  toggleDarkMode,
  setIsLabelInputVisible,
  isLabelInputVisible,
  note,
  onToggleRichText
}: UseNoteEditorKeyboardShortcutsProps) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Handle ALT + A for fullscreen toggle
      if (e.altKey && e.key === 'a') {
        e.preventDefault();
        setIsFullScreen(!isFullScreen);
        return;
      }

      // Only respond to other keyboard shortcuts if Ctrl/Cmd key is pressed
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'm': // Changed from 'x' to 'm' for new note
            e.preventDefault();
            if (e.shiftKey) {
              // CTRL + SHIFT + M: Toggle Rich Text
              onToggleRichText();
            } else {
              onCreateNote();
            }
            break;
          case 'g': // Generate title
            e.preventDefault();
            handleTitleGeneration();
            break;
          case 'o': // Import (Ctrl + O)
            e.preventDefault();
            document.getElementById('file-input')?.click();
            break;
          case 'e': // Export
            e.preventDefault();
            onExportNote(note);
            break;
          case 'd': // Delete note
            e.preventDefault();
            onDeleteNote();
            break;
          case 'l':
            e.preventDefault();
            if (e.shiftKey) {
              // CTRL + SHIFT + L: Toggle manual label input
              setIsLabelInputVisible(!isLabelInputVisible);
            } else {
              // CTRL + L: Generate labels with AI
              handleLabelGeneration();
            }
            break;
        }
      } else if (e.key === 'Escape' && isLabelInputVisible) {
        setIsLabelInputVisible(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isFullScreen,
    onCreateNote,
    onExportNote,
    onDeleteNote,
    toggleDarkMode,
    isLabelInputVisible,
    setIsLabelInputVisible,
    note,
    handleTitleGeneration,
    handleLabelGeneration,
    setIsFullScreen,
    onToggleRichText
  ]);
};
