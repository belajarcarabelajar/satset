/**
 * @file MobileToolbarDropdown.tsx
 * @description Overflow action menu (three-dot button) used in the mobile
 * note editor toolbar. Groups all secondary actions that would not fit in the
 * constrained mobile header into a single dropdown menu.
 *
 * Included actions: New Note, Share Notebook (Team plan only), AI Summarizer,
 * AI Writing Assistant (with Smart Highlight support), Import File, Upload
 * Image (OCR), Export Note, Dark/Light Mode toggle, and Delete Note.
 *
 * File picker dialogs are created imperatively with `document.createElement`
 * to avoid the need for hidden `<input>` refs inside a dropdown portal.
 *
 * @module components/note-editor
 */

import { useId, useState } from 'react';
import { MoreVertical, Download, Plus, Moon, Sun, Upload, ImagePlus, Sparkles, Wand2, Trash2, Share2 } from 'lucide-react';
import { Note } from '@/hooks/useNotes';
import { toast } from 'sonner';
import { processFile } from '@/lib/fileImport';
import { validateImageFile, extractTextFromImage } from '@/utils/imageOCR';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const AI_LABEL = 'dikirim ke penyedia AI';

/** Props for the {@link MobileToolbarDropdown} component. */
interface MobileToolbarDropdownProps {
  /** The currently active note; used for export and as context for AI actions. */
  note: Note;
  /** Whether the AI summary generation is in progress. */
  isGeneratingSummary?: boolean;
  /** Triggers AI summary generation. Omit to hide the menu item. */
  handleSummaryGeneration?: () => void;
  /** Whether the AI writing assistant is in progress. */
  isGeneratingWriting?: boolean;
  /** Triggers AI writing assistant. Omit to hide the menu item. */
  handleWritingAssistantGeneration?: () => void;
  /** Exports the note to a downloadable file. */
  onExportNote: (note: Note) => void;
  /** Deletes the current note (confirmation handled by parent). */
  onDeleteNote: () => void;
  /** Whether dark mode is currently enabled. */
  isDarkMode: boolean;
  /** Toggles between dark and light mode. */
  toggleDarkMode: () => void;
  /** Creates a new blank note. */
  onCreateNote: () => void;
  /** Called with parsed file content after a successful file import. */
  onImportFile: (content: string, filename: string) => void;
  /** Called with OCR-extracted text after a successful image upload. */
  onImageText: (text: string) => void;
  /** When true the Share Notebook item is shown (Team plan feature). */
  isTeam?: boolean;
  /** Opens the share-note dialog. Only rendered when `isTeam` is true. */
  onShareNote?: () => void;
  /** Whether text is currently selected in the editor (enables Smart Highlight mode). */
  hasTextSelection?: boolean;
}

/**
 * MobileToolbarDropdown renders a three-dot overflow button that opens a
 * dropdown menu containing all secondary note-editor actions. Intended for
 * the mobile toolbar where horizontal space is limited.
 */
const MobileToolbarDropdown = ({
  note,
  isGeneratingSummary,
  handleSummaryGeneration,
  isGeneratingWriting,
  handleWritingAssistantGeneration,
  onExportNote,
  onDeleteNote,
  isDarkMode,
  toggleDarkMode,
  onCreateNote,
  onImportFile,
  onImageText,
  isTeam,
  onShareNote,
  hasTextSelection = false,
}: MobileToolbarDropdownProps) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleImageUpload = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/gif,image/webp,image/bmp';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const validationError = validateImageFile(file);
      if (validationError) {
        toast.error(validationError);
        return;
      }
      toast.info('Mengekstrak teks dari gambar...');
      try {
        const text = await extractTextFromImage(file);
        onImageText(text);
        toast.success(`Teks berhasil diekstrak (${text.length} karakter)`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal memproses gambar.';
        toast.error(message);
      }
    };
    input.click();
    setIsOpen(false);
  };

  const handleImportClick = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,.md,.csv,.json,.xml,.html,.htm,.pdf,.ppt,.pptx,.doc,.docx,.xlsx';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      try {
        const result = await processFile(file);
        onImportFile(result.content, result.filename);
        toast.success(`"${result.filename}" imported successfully.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Failed to read file.';
        toast.error(message);
      }
    };
    input.click();
    setIsOpen(false);
  };

  const handleCreateNote = () => {
    setIsOpen(false);
    onCreateNote();
  };

  const handleShareNote = () => {
    setIsOpen(false);
    if (onShareNote) onShareNote();
  };

  const handleGenerateSummary = () => {
    setIsOpen(false);
    if (!isGeneratingSummary && handleSummaryGeneration) {
      handleSummaryGeneration();
    }
  };

  const handleGenerateWriting = () => {
    setIsOpen(false);
    if (!isGeneratingWriting && handleWritingAssistantGeneration) {
      handleWritingAssistantGeneration();
    }
  };

  const handleExport = () => {
    setIsOpen(false);
    onExportNote(note);
  };

  const handleToggleDarkMode = () => {
    setIsOpen(false);
    toggleDarkMode();
  };

  const handleDelete = () => {
    setIsOpen(false);
    onDeleteNote();
  };

  // Smart Highlight: Dynamic label for writing assistant
  const writingLabel = isGeneratingWriting
    ? 'Improving...'
    : hasTextSelection
      ? '✨ Improve Selection'
      : 'AI Writing Assistant';
  const summaryLabel = isGeneratingSummary ? 'Summarizing...' : 'AI Summarizer';
  const summaryCaptionId = useId();
  const writingCaptionId = useId();

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <button
          className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors"
          title="More options"
          aria-label="More options"
          type="button"
        >
          <MoreVertical className="h-5 w-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 z-9999"
        sideOffset={8}
        side="bottom"
      >
        <DropdownMenuItem
          onClick={handleCreateNote}
          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
        >
          <Plus className="h-4 w-4" />
          <span>New Note</span>
        </DropdownMenuItem>

        {isTeam && onShareNote && (
          <DropdownMenuItem
            onClick={handleShareNote}
            className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
          >
            <Share2 className="h-4 w-4" />
            <span>Share Notebook</span>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator className="bg-gray-200 dark:bg-gray-600" />


        {handleSummaryGeneration && (
          <DropdownMenuItem
            onClick={handleGenerateSummary}
            disabled={isGeneratingSummary}
            className="flex items-center gap-2 cursor-pointer hover:bg-purple-100 dark:hover:bg-purple-900/40 focus:bg-purple-100 dark:focus:bg-purple-900/40 disabled:opacity-50 disabled:cursor-not-allowed text-purple-600 dark:text-purple-400"
            aria-label={summaryLabel}
            aria-describedby={summaryCaptionId}
          >
            <Wand2 className="h-4 w-4" />
            <span className="flex flex-col gap-0.5">
              <span>{summaryLabel}</span>
              <span id={summaryCaptionId} className="sr-only">{AI_LABEL}</span>
            </span>
          </DropdownMenuItem>
        )}

        {handleWritingAssistantGeneration && (
          <DropdownMenuItem
            onClick={handleGenerateWriting}
            disabled={isGeneratingWriting}
            className={`flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${hasTextSelection && !isGeneratingWriting
              ? 'hover:bg-indigo-100 dark:hover:bg-indigo-900/40 focus:bg-indigo-100 dark:focus:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 font-medium'
              : 'hover:bg-blue-100 dark:hover:bg-blue-900/40 focus:bg-blue-100 dark:focus:bg-blue-900/40 text-blue-600 dark:text-blue-400'
              }`}
            aria-label={writingLabel}
            aria-describedby={writingCaptionId}
          >
            <Sparkles className="h-4 w-4" />
            <span className="flex flex-col gap-0.5">
              <span>{writingLabel}</span>
              <span id={writingCaptionId} className="sr-only">{AI_LABEL}</span>
            </span>
          </DropdownMenuItem>
        )}

        <DropdownMenuSeparator className="bg-gray-200 dark:bg-gray-600" />

        <DropdownMenuItem
          onClick={handleImportClick}
          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
        >
          <Upload className="h-4 w-4" />
          <span>Import File</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={handleImageUpload}
          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
        >
          <ImagePlus className="h-4 w-4" />
          <span>Upload Gambar (OCR)</span>
        </DropdownMenuItem>

        <DropdownMenuItem
          onClick={handleExport}
          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
        >
          <Download className="h-4 w-4" />
          <span>Export Note</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="bg-gray-200 dark:bg-gray-600" />

        <DropdownMenuItem
          onClick={handleToggleDarkMode}
          className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 focus:bg-gray-100 dark:focus:bg-gray-700"
        >
          {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
        </DropdownMenuItem>

        <DropdownMenuSeparator className="bg-gray-200 dark:bg-gray-600" />

        <DropdownMenuItem
          onClick={handleDelete}
          className="flex items-center gap-2 cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/20 focus:bg-red-100 dark:focus:bg-red-900/20 text-red-600 dark:text-red-400"
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete Note</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default MobileToolbarDropdown;
