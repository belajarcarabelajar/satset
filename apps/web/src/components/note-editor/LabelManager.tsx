/**
 * @file LabelManager.tsx
 * @description Inline label creation widget displayed in the note editor
 * toolbar. When no label input is visible it renders a Tag icon button
 * (hidden when the note already has 2 labels). Clicking the button shows a
 * small inline text input. Submitting the form calls `onAddLabel`; pressing
 * Escape cancels and hides the input.
 *
 * Label removal is handled externally (e.g. from {@link NoteEditorFooter})
 * via the `onRemoveLabel` callback, which is passed through but not used
 * inside this component.
 *
 * @module components/note-editor
 */

import { useState } from 'react';
import { Tag } from 'lucide-react';
import { Note } from '@/hooks/useNotes';
import { cn } from '@/lib/utils';

/** Props for the {@link LabelManager} component. */
interface LabelManagerProps {
  /** The note whose labels are being managed. */
  note: Note;
  /** Whether the inline label text input is currently shown. */
  isLabelInputVisible: boolean;
  /** Callback to show or hide the inline label input. */
  setIsLabelInputVisible: (visible: boolean) => void;
  /** Called with the trimmed label string when the form is submitted. */
  onAddLabel: (label: string) => void;
  /**
   * Called when a label badge's remove button is clicked.
   * Currently received from the parent but label removal UI lives in
   * {@link NoteEditorFooter}; kept here for API consistency.
   */
  onRemoveLabel: (label: string) => void;
}

/**
 * LabelManager renders either a Tag icon button (to show the input) or an
 * inline text form for adding a new label to the current note. Up to 2 labels
 * per note are allowed; the button is hidden when the limit is reached.
 */
const LabelManager = ({
  note,
  isLabelInputVisible,
  setIsLabelInputVisible,
  onAddLabel,
  onRemoveLabel: _onRemoveLabel
}: LabelManagerProps) => {
  const [labelInput, setLabelInput] = useState('');

  const handleLabelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedValue = labelInput.trim();

    if (trimmedValue && (note.labels || []).length < 2 && !(note.labels || []).includes(trimmedValue)) {
      onAddLabel(trimmedValue);
      setLabelInput('');
      setIsLabelInputVisible(false);
    }
  };

  const handleLabelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsLabelInputVisible(false);
      setLabelInput('');
    }
  };

  return (
    <>
      {/* Add Label Input or Button */}
      {isLabelInputVisible ? (
        <form onSubmit={handleLabelSubmit} className="flex items-center gap-1">
          <input
            type="text"
            value={labelInput}
            onChange={(e) => setLabelInput(e.target.value)}
            onKeyDown={handleLabelKeyDown}
            placeholder="Label name..."
            className="w-24 px-2 py-1 border border-gray-300 dark:border-gray-600 rounded text-xs bg-white dark:bg-gray-700"
            maxLength={20}
            autoFocus
          />
          <button
            type="submit"
            disabled={!labelInput.trim() || (note.labels || []).includes(labelInput.trim())}
            className={cn(
              "px-2 py-1 rounded text-xs",
              labelInput.trim() && !(note.labels || []).includes(labelInput.trim())
                ? "bg-blue-500 hover:bg-blue-600 text-white"
                : "bg-gray-300 dark:bg-gray-600 text-gray-500 cursor-not-allowed"
            )}
          >
            Add
          </button>
        </form>
      ) : (
        (note.labels || []).length < 2 && (
          <button
            onClick={() => setIsLabelInputVisible(true)}
            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
            title="Add manual label"
            aria-label="Add manual label"
          >
            <Tag className="h-5 w-5" />
          </button>
        )
      )}
    </>
  );
};

export default LabelManager;
