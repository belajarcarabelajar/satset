/**
 * @file ToolbarActions.tsx
 * @description Desktop toolbar action buttons for the note editor.
 * Renders individual icon buttons for: New Note, Generate Title, Generate
 * Labels, AI Summarizer, AI Writing Assistant (with Smart Highlight support),
 * Import File, Export Note, Image OCR Upload, Audio Recorder, Delete Note,
 * Dark/Light Mode toggle, and Fullscreen toggle.
 *
 * The `isTablet` prop trims the set of visible buttons to match the tablet
 * toolbar layout (AI summarizer, writing assistant, import, and export are
 * moved into {@link TabletToolbarDropdown} on tablet).
 *
 * @module components/note-editor
 */

import { useId } from 'react';
import { Download, Maximize, Minimize, Moon, Sun, Plus, Trash2, Wand2, PenTool } from 'lucide-react';
import { Note } from '@/hooks/useNotes';
import LabelGeneratorButton from '@/components/LabelGeneratorButton';
import TitleGeneratorButton from '@/components/TitleGeneratorButton';
import ImportButton from './ImportButton';
import ImageUploadButton from './ImageUploadButton';
import AudioRecorder from '@/components/AudioRecorder';

const AI_LABEL = 'dikirim ke penyedia AI';

/** Props for the {@link ToolbarActions} component. */
interface ToolbarActionsProps {
  /** The currently active note; used as context for export and AI actions. */
  note: Note;
  /** Whether AI labels are being generated. */
  isGeneratingLabels: boolean;
  /** Triggers AI label generation. */
  handleLabelGeneration: () => void;
  /** Exports the note to a downloadable file. */
  onExportNote: (note: Note) => void;
  /** Deletes the current note (confirmation handled by parent). */
  onDeleteNote: () => void;
  /** Whether the editor is in fullscreen mode. */
  isFullScreen: boolean;
  /** Toggles fullscreen mode. */
  setIsFullScreen: (value: boolean) => void;
  /** Whether dark mode is active. */
  isDarkMode: boolean;
  /** Toggles dark/light mode. */
  toggleDarkMode: () => void;
  /** Creates a new blank note. */
  onCreateNote: () => void;
  /** Whether an AI title is being generated. */
  isGeneratingTitle: boolean;
  /** Triggers AI title generation. */
  handleTitleGeneration: () => void;
  /** Whether an AI summary is being generated. */
  isGeneratingSummary?: boolean;
  /** Triggers AI summary generation. */
  handleSummaryGeneration?: () => void;
  /** Whether the AI writing assistant is running. */
  isGeneratingWriting?: boolean;
  /** Triggers the AI writing assistant. */
  handleWritingAssistantGeneration?: () => void;
  /** Called with parsed file content after a successful import. */
  onImportFile: (content: string, filename: string) => void;
  /** Called with audio transcription text and optional cursor offset. */
  onAudioTranscription: (text: string, cursorPosition?: number) => void;
  /** Called with OCR-extracted text from an uploaded image. */
  onImageText: (text: string) => void;
  /** Ref forwarded to the audio recorder for cursor-position insertion. */
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
  /** Reserved for future use (logout is handled by ProfileMenu). */
  onLogout?: () => void;
  /**
   * When `true` the AI summarizer, writing assistant, import, and export
   * buttons are hidden (they appear in {@link TabletToolbarDropdown} instead).
   */
  isTablet?: boolean;
  /** Whether text is currently selected in the editor (Smart Highlight mode). */
  hasTextSelection?: boolean;
}

/**
 * ToolbarActions renders the individual icon buttons in the desktop note
 * editor toolbar. On tablet (`isTablet = true`) only the subset of buttons
 * that are not duplicated in {@link TabletToolbarDropdown} is shown.
 */
const ToolbarActions = ({
  note,
  isGeneratingLabels,
  handleLabelGeneration,
  onExportNote,
  onDeleteNote,
  isFullScreen,
  setIsFullScreen,
  isDarkMode,
  toggleDarkMode,
  onCreateNote,
  isGeneratingTitle,
  handleTitleGeneration,
  isGeneratingSummary,
  handleSummaryGeneration,
  isGeneratingWriting,
  handleWritingAssistantGeneration,
  onImportFile,
  onAudioTranscription,
  onImageText,
  textareaRef,
  onLogout: _onLogout,
  isTablet = false,
  hasTextSelection = false,
}: ToolbarActionsProps) => {
  // Smart Highlight: Dynamic tooltip and styling based on selection state
  const writingAssistantTitle = isGeneratingWriting
    ? 'AI sedang memproses...'
    : hasTextSelection
      ? 'AI: Improve Selection'
      : 'AI Writing Assistant';
  const aiLabelId = useId();

  return (
    <div className="flex items-center gap-2 flex-nowrap">
      <button
        data-tour="new-note"
        onClick={onCreateNote}
        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
        title="Create new note (Ctrl+N)"
        aria-label="Create new note"
      >
        <Plus className="h-5 w-5" />
      </button>

      <div className="flex items-center">
        <div className="flex items-center gap-2">
          <TitleGeneratorButton
            isGeneratingTitle={isGeneratingTitle}
            onTitleGeneration={handleTitleGeneration}
            aiLabelId={aiLabelId}
          />

          <LabelGeneratorButton
            isGeneratingLabels={isGeneratingLabels}
            onLabelGeneration={handleLabelGeneration}
            aiLabelId={aiLabelId}
          />

          {!isTablet && (
            <>
              <button
                data-tour="ai-summarizer"
                onClick={handleSummaryGeneration}
                disabled={isGeneratingSummary}
                className={`p-1 rounded transition-colors ${isGeneratingSummary
                  ? 'opacity-50 cursor-not-allowed bg-gray-100 dark:bg-gray-800'
                  : 'hover:bg-purple-100 dark:hover:bg-purple-900 text-purple-600 dark:text-purple-400'
                  }`}
                title="AI Summarizer"
                aria-label="AI Summarizer"
                aria-describedby={aiLabelId}
              >
                <Wand2 className={`h-5 w-5 ${isGeneratingSummary ? 'animate-pulse' : ''}`} />
              </button>

              <button
                data-tour="ai-writing-assistant"
                onClick={handleWritingAssistantGeneration}
                disabled={isGeneratingWriting}
                className={`p-1 rounded transition-all duration-200 ${isGeneratingWriting
                  ? 'opacity-50 cursor-not-allowed bg-gray-100 dark:bg-gray-800'
                  : hasTextSelection
                    ? 'hover:bg-indigo-100 dark:hover:bg-indigo-900 text-indigo-500 dark:text-indigo-400 ring-1 ring-indigo-300 dark:ring-indigo-600 ring-offset-1 dark:ring-offset-gray-900'
                    : 'hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-600 dark:text-blue-400'
                  }`}
                title={writingAssistantTitle}
                aria-label={writingAssistantTitle}
                aria-describedby={aiLabelId}
              >
                <PenTool className={`h-5 w-5 transition-transform duration-200 ${isGeneratingWriting ? 'animate-pulse' : ''} ${hasTextSelection && !isGeneratingWriting ? 'scale-110' : ''}`} />
              </button>
            </>
          )}
        </div>
        {/* Screen readers only: a visible caption made the toolbar wrap (owner, 2026-11-10). */}
        <span id={aiLabelId} className="sr-only">
          {AI_LABEL}
        </span>
      </div>

      {!isTablet && (
        <>
          <ImportButton onImportFile={onImportFile} />

          <button
            data-tour="export"
            onClick={() => onExportNote(note)}
            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
            title="Export note (Ctrl+E)"
            aria-label="Export note"
          >
            <Download className="h-5 w-5" />
          </button>
        </>
      )}

      <ImageUploadButton onTextExtracted={onImageText} />

      <AudioRecorder onTranscriptionComplete={onAudioTranscription} textareaRef={textareaRef} />

      <button
        data-tour="delete-note"
        onClick={onDeleteNote}
        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
        title="Delete note (Ctrl+D)"
        aria-label="Delete note"
      >
        <Trash2 className="h-5 w-5" />
      </button>

      {!isTablet && (
        <button
          data-tour="dark-mode"
          onClick={toggleDarkMode}
          className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
          title="Toggle dark mode"
          aria-label="Toggle dark mode"
        >
          {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
      )}

      <button
        data-tour="fullscreen"
        onClick={() => setIsFullScreen(!isFullScreen)}
        className="p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded"
        title={isFullScreen ? "Exit fullscreen (Alt+A)" : "Enter fullscreen (Alt+A)"}
        aria-label={isFullScreen ? "Exit fullscreen" : "Enter fullscreen"}
      >
        {isFullScreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
      </button>
    </div>
  );
};

export default ToolbarActions;
