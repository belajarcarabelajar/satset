/**
 * @file NoteEditorFooter.tsx
 * @description Status bar rendered at the bottom of the note editor.
 * Displays live word, character, and sentence counts derived from the current
 * note content, the last-modified timestamp, the total number of notes, and
 * any labels attached to the note (with optional remove buttons).
 *
 * @module components/note-editor
 */

import { X } from 'lucide-react';
import { getStats, getFormattedDate } from '@/hooks/useNotes';

/** Props for the {@link NoteEditorFooter} component. */
interface NoteEditorFooterProps {
  /** Raw note content used to compute word/character/sentence statistics. */
  content: string;
  /** Unix timestamp (ms) of the last note modification. */
  timestamp: number;
  /** Total number of notes in the user's collection. */
  totalNotes: number;
  /** Labels currently attached to the note. */
  labels?: string[];
  /** Optional callback; when provided each label badge shows a remove button. */
  onRemoveLabel?: (label: string) => void;
}

/**
 * NoteEditorFooter renders the bottom status bar of the note editor showing
 * live content statistics (words, characters, sentences), the last-modified
 * date, the total note count, and removable label badges.
 */
const NoteEditorFooter = ({ content, timestamp, totalNotes, labels = [], onRemoveLabel }: NoteEditorFooterProps) => {
  const stats = getStats(content);
  
  return (
    <div className="flex items-center justify-between gap-2 text-xs p-2 text-gray-500 dark:text-gray-400 border-t border-gray-200 dark:border-gray-700">
      <div className="truncate">
        {stats.words} words | {stats.characters} characters
        <span className="hidden sm:inline"> | {stats.sentences} sentences | {totalNotes} notes</span>
        {' '}| Last modified: {getFormattedDate(timestamp)}
      </div>

      {labels.length > 0 && (
        <div className="flex items-center gap-1.5 shrink-0">
          {labels.map((label, index) => (
            <div
              key={index}
              className="flex items-center gap-1 px-2 py-0.5 bg-blue-100 dark:bg-blue-800 text-blue-800 dark:text-blue-100 rounded-full text-xs"
            >
              <span>{label}</span>
              {onRemoveLabel && (
                <button
                  onClick={() => onRemoveLabel(label)}
                  className="hover:bg-blue-200 dark:hover:bg-blue-700 rounded-full p-0.5"
                  aria-label={`Remove ${label} label`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default NoteEditorFooter;
