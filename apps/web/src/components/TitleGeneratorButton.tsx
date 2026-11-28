/**
 * @file TitleGeneratorButton.tsx
 * @description Small icon button that triggers AI-powered title generation for
 * the currently active note.  Rendered inside the note-editor toolbar alongside
 * `LabelGeneratorButton`.
 *
 * Key exports:
 * - `TitleGeneratorButton` (default) — toolbar icon button
 *
 * Related modules:
 * - `LabelGeneratorButton` — sibling button for AI label generation
 * - `NoteEditor` — parent component that owns the `isGeneratingTitle` state
 * - `@/utils/titleGenerator` — AI title-generation utility
 */

import { useId } from 'react';
import { Edit } from 'lucide-react';
import { cn } from '@/lib/utils';

const AI_LABEL = 'dikirim ke penyedia AI';

/** Props for {@link TitleGeneratorButton}. */
interface TitleGeneratorButtonProps {
  /** When `true` the button is disabled and shows a text placeholder
   *  instead of the icon to indicate generation is in progress. */
  isGeneratingTitle: boolean;
  /** Called when the button is clicked to trigger title generation. */
  onTitleGeneration: () => void;
  /** Id of the screen-reader-only "dikirim ke penyedia AI" caption the parent already renders;
   *  without it the button renders its own. */
  aiLabelId?: string;
}

/**
 * Toolbar icon button that triggers AI title generation for the current note.
 *
 * Shows an edit/pencil icon in the idle state and a text placeholder while
 * generation is in progress.  The keyboard shortcut hint **Ctrl+G** is exposed
 * via the `title` attribute.
 *
 * @param props - See {@link TitleGeneratorButtonProps}.
 */
const TitleGeneratorButton = ({ isGeneratingTitle, onTitleGeneration, aiLabelId }: TitleGeneratorButtonProps) => {
  const ownLabelId = useId();
  const button = (
    <button
      data-tour="generate-title"
      onClick={onTitleGeneration}
      className={cn(
        "p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded",
        isGeneratingTitle && "opacity-50 cursor-not-allowed"
      )}
      disabled={isGeneratingTitle}
      title="Generate title from content (Ctrl+G)"
      aria-label="Generate title"
      aria-describedby={aiLabelId ?? ownLabelId}
    >
      {isGeneratingTitle ? "..." : <Edit className="h-5 w-5" />}
    </button>
  );
  if (aiLabelId) return button;
  return (
    <span className="inline-flex">
      {button}
      <span id={ownLabelId} className="sr-only">
        {AI_LABEL}
      </span>
    </span>
  );
};

export default TitleGeneratorButton;
