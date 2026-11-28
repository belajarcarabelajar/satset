/**
 * @file LabelGeneratorButton.tsx
 * @description Small icon button that triggers AI-powered label generation for the
 * currently active note.  Renders inside the note-editor toolbar alongside
 * `TitleGeneratorButton`.
 *
 * Key exports:
 * - `LabelGeneratorButton` (default) — toolbar icon button
 *
 * Related modules:
 * - `TitleGeneratorButton` — sibling button for AI title generation
 * - `NoteEditor` — parent component that owns the `isGeneratingLabels` state
 * - `@/utils/labelGenerator` — AI label-generation utility
 */

import { useId } from 'react';
import { Tags } from 'lucide-react';
import { cn } from '@/lib/utils';

const AI_LABEL = 'dikirim ke penyedia AI';

/** Props for {@link LabelGeneratorButton}. */
interface LabelGeneratorButtonProps {
  /** When `true` the button is disabled and shows a text placeholder
   *  instead of the icon to indicate generation is in progress. */
  isGeneratingLabels: boolean;
  /** Called when the button is clicked to trigger label generation. */
  onLabelGeneration: () => void;
  /** Id of the screen-reader-only "dikirim ke penyedia AI" caption the parent already renders;
   *  without it the button renders its own. */
  aiLabelId?: string;
}

/**
 * Toolbar icon button that triggers AI label generation for the current note.
 *
 * Shows a tags icon in the idle state and a text placeholder while generation is
 * in progress.  The keyboard shortcut hint **Ctrl+L** is exposed via the `title`
 * attribute.
 *
 * @param props - See {@link LabelGeneratorButtonProps}.
 */
const LabelGeneratorButton = ({ isGeneratingLabels, onLabelGeneration, aiLabelId }: LabelGeneratorButtonProps) => {
  const ownLabelId = useId();
  const button = (
    <button
      data-tour="generate-labels"
      onClick={onLabelGeneration}
      className={cn(
        "p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded",
        isGeneratingLabels && "opacity-50 cursor-not-allowed"
      )}
      disabled={isGeneratingLabels}
      title="Generate labels from content (Ctrl+L)"
      aria-label="Generate labels"
      aria-describedby={aiLabelId ?? ownLabelId}
    >
      {isGeneratingLabels ? "..." : <Tags className="h-5 w-5" />}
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

export default LabelGeneratorButton;
