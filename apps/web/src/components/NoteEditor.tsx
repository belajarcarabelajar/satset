/**
 * @file NoteEditor.tsx
 * @description Main note-editing surface of the application.  Renders a title
 * input, a rich-text / plain-text toggling editor (lazy-loaded), a toolbar with
 * AI features, and a footer with metadata.  Handles auto-save, offline status
 * detection, AI title/label generation, file/image drag-and-drop, copy, export,
 * and delete flows.
 *
 * Key exports:
 * - `NoteEditor` (default) — full-featured note editor pane
 *
 * Internal helpers:
 * - `useOnlineStatus` — lightweight online/offline detector
 * - `getTextareaSelection` — extracts a selection from a textarea element
 *
 * Related modules:
 * - `./note-editor/` — toolbar, footer, keyboard-shortcuts, rich-text editor, drop-zone
 * - `FloatingAudioButton` — mobile FAB mounted inside the editor
 * - `@/hooks/useNotes` — `Note` type and mutation callbacks
 * - `@/utils/labelGenerator`, `@/utils/titleGenerator` — AI content-generation utilities
 */

import { useRef, useEffect, useState, useCallback, Suspense, lazy } from 'react';
import { Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { Note } from '@/hooks/useNotes';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { Skeleton } from '@/components/ui/skeleton';
import { generateLabels } from '@/utils/labelGenerator';
import { generateTitle } from '@/utils/titleGenerator';
import { useSubscription } from '@/hooks/useSubscription';
import NoteEditorToolbar from './note-editor/NoteEditorToolbar';
import NoteEditorFooter from './note-editor/NoteEditorFooter';
import { useNoteContent, type EditorSelection } from './note-editor/useNoteContent';
import { useNoteEditorKeyboardShortcuts } from './note-editor/useNoteEditorKeyboardShortcuts';
import DropZone from './note-editor/DropZone';
import FloatingAudioButton from './FloatingAudioButton';

const RichTextEditor = lazy(() => import('./note-editor/RichTextEditor'));
import type { ActiveFormats } from './note-editor/RichTextEditor';
import { sanitizeMarkdown } from '@/utils/markdownConverter';
import ProductTour from './tour/ProductTour';
import { useTour } from '@/hooks/useTour';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';

const useOnlineStatus = () => {
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOffline;
};

/** Props for {@link NoteEditor}. */
interface NoteEditorProps {
  /** The note currently open in the editor. */
  note: Note;
  /** Callback to persist partial updates to the active note. */
  onUpdateNote: (id: string, updates: Partial<Note>) => Promise<boolean> | void;
  /** Callback to delete the active note. */
  onDeleteNote: (id: string) => void;
  /** Callback to trigger a note export (plain-text or rich-text). */
  onExportNote: (note: Note, isRichText?: boolean) => void;
  /** Whether the editor is currently in full-screen mode. */
  isFullScreen: boolean;
  /** Setter for the full-screen state, shared with the parent layout. */
  setIsFullScreen: (value: boolean) => void;
  /** Whether the app is in dark mode. */
  isDarkMode: boolean;
  /** Toggles dark / light mode. */
  toggleDarkMode: () => void;
  /** Callback to create a new note. */
  onCreateNote: () => void;
  /** Total number of notes (used for display purposes in the toolbar). */
  totalNotes: number;
  /** Optional logout handler forwarded to the profile menu. */
  onLogout?: () => void;
  /** Callback to show the mobile sidebar. */
  onShowSidebar?: () => void;
}

/**
 * Capture the current text selection from a textarea element.
 * Returns EditorSelection if there is a non-empty selection, null otherwise.
 */
function getTextareaSelection(textarea: HTMLTextAreaElement, content: string): EditorSelection | null {
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;

  // No selection (just a cursor) or collapsed selection
  if (start === end) return null;

  const selectedText = content.substring(start, end);
  if (!selectedText.trim()) return null;

  return {
    text: selectedText,
    startOffset: start,
    endOffset: end,
  };
}

/**
 * Capture the current text selection from a contentEditable (Rich Text) editor.
 * Uses window.getSelection() and computes character offsets relative to
 * the plain text content string.
 *
 * Strategy: We find the selected text via window.getSelection().toString(),
 * then locate its position within the full content string.
 * For reliable offset mapping, we use the editor's textContent.
 */
function getRichTextSelection(content: string): EditorSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const selectedText = sel.toString();
  if (!selectedText.trim()) return null;

  // Get the contentEditable element
  const rtfEditor = document.querySelector('[contentEditable="true"]') as HTMLElement;
  if (!rtfEditor) return null;

  // Compute offset within the editor's textContent
  let range: Range;
  try {
    range = sel.getRangeAt(0);
  } catch {
    // rangeCount can drop to 0 between the guard above and this call
    // (e.g. when user clicks away or a browser extension clears the selection)
    return null;
  }
  const preRange = document.createRange();
  preRange.selectNodeContents(rtfEditor);
  preRange.setEnd(range.startContainer, range.startOffset);
  const startOffset = preRange.toString().length;
  const endOffset = startOffset + selectedText.length;

  // Validate offsets against content length
  if (startOffset < 0 || endOffset > content.length + 100) {
    // Fallback: try to find the selected text within content
    const idx = content.indexOf(selectedText);
    if (idx !== -1) {
      return {
        text: selectedText,
        startOffset: idx,
        endOffset: idx + selectedText.length,
      };
    }
    return null;
  }

  return {
    text: selectedText,
    startOffset,
    endOffset,
  };
}

/**
 * Check if there is currently a non-empty text selection in the editor.
 * Used for UX indicators (toolbar label changes, icon color changes).
 */
function checkHasSelection(showRichText: boolean, textareaRef: React.RefObject<HTMLTextAreaElement>): boolean {
  if (showRichText) {
    const sel = window.getSelection();
    return !!(sel && !sel.isCollapsed && sel.toString().trim().length > 0);
  } else {
    const textarea = textareaRef.current;
    if (!textarea) return false;
    return textarea.selectionStart !== textarea.selectionEnd;
  }
}

/**
 * Main note-editing surface of the Satset application.
 *
 * Manages:
 * - Title input with auto-save debouncing
 * - Plain-text textarea and lazy-loaded rich-text editor
 * - AI title and label generation (gated behind subscription plan)
 * - Audio transcription via `FloatingAudioButton` (mobile)
 * - File / image drag-and-drop import
 * - Copy, export, and delete flows with confirmation dialogs
 * - Offline status detection via `useOnlineStatus`
 * - Keyboard shortcuts via `useNoteEditorKeyboardShortcuts`
 * - Onboarding product tour via `useTour` / `ProductTour`
 *
 * @param props - See {@link NoteEditorProps}.
 */
const NoteEditor = ({
  note,
  onUpdateNote,
  onDeleteNote,
  onExportNote,
  isFullScreen,
  setIsFullScreen,
  isDarkMode,
  toggleDarkMode,
  onCreateNote,
  totalNotes,
  onLogout,
  onShowSidebar
}: NoteEditorProps) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isMobile = useIsMobile();
  const isOffline = useOnlineStatus();
  const { isPro, isCreatorBypass } = useSubscription();
  const [isGeneratingLabels, setIsGeneratingLabels] = useState(false);
  const [isLabelInputVisible, setIsLabelInputVisible] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ content: string; filename: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // Delayed AI results compare against this to avoid writing into another note's editor.
  const currentNoteIdRef = useRef(note.id);
  useEffect(() => {
    currentNoteIdRef.current = note.id;
  }, [note.id]);

  // Smart Highlight: Track whether user has text selected in the editor
  const [hasTextSelection, setHasTextSelection] = useState(false);

  // Initialize Rich Text mode from localStorage
  const [showRichTextToolbar, setShowRichTextToolbar] = useState(() => {
    const saved = localStorage.getItem('richTextMode');
    return saved !== null ? saved === 'true' : false;
  });
  const [showRichTextConfirmDialog, setShowRichTextConfirmDialog] = useState(false);
  const [isCopied, setIsCopied] = useState(false);

  // Initialize Product Tour
  const tour = useTour();

  // Persist Rich Text mode to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('richTextMode', showRichTextToolbar.toString());
  }, [showRichTextToolbar]);

  // Smart Highlight: Listen for selection changes to update hasTextSelection
  // Uses 'selectionchange' on document (works for both textarea and contentEditable)
  useEffect(() => {
    const handleSelectionChange = () => {
      const hasSel = checkHasSelection(showRichTextToolbar, textareaRef);
      setHasTextSelection(hasSel);
    };

    document.addEventListener('selectionchange', handleSelectionChange);
    return () => {
      document.removeEventListener('selectionchange', handleSelectionChange);
    };
  }, [showRichTextToolbar]);

  const {
    title,
    setTitle,
    content,
    setContent,
    isGeneratingTitle,
    handleTitleGeneration,
    isGeneratingSummary,
    handleSummaryGeneration,
    summaryPreview,
    setSummaryPreview,
    isGeneratingWriting,
    handleWritingAssistantGeneration: _handleWritingAssistantGeneration
  } = useNoteContent({ note, onUpdateNote });

  // ─── Rich Text Formatting State ───
  const [activeFormats, setActiveFormats] = useState<ActiveFormats>({
    blockType: 'Body',
    fontSize: '16px',
    lineHeight: '1.5'
  });

  const handleSelectionChange = useCallback((formats: ActiveFormats) => {
    setActiveFormats(formats);
  }, []);

  const trackSaving = useCallback(() => {
    setIsSaving(true);
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }
    saveTimeoutRef.current = setTimeout(() => {
      setIsSaving(false);
    }, 1000);
  }, []);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  const prevContentRef = useRef(content);
  const prevTitleRef = useRef(title);

  useEffect(() => {
    if (prevContentRef.current !== content || prevTitleRef.current !== title) {
      trackSaving();
      prevContentRef.current = content;
      prevTitleRef.current = title;
    }
  }, [content, title, trackSaving]);

  // Memoized callbacks to prevent unnecessary re-renders
  const handleLabelGeneration = useCallback(async () => {
    if (isGeneratingLabels || !content) return;

    setIsGeneratingLabels(true);
    try {
      const generatedLabels = await generateLabels(content);
      onUpdateNote(note.id, { labels: generatedLabels });
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[NoteEditor] Failed to generate labels:', error);
      }
    } finally {
      setIsGeneratingLabels(false);
    }
  }, [isGeneratingLabels, content, note.id, onUpdateNote]);

  const handleManualLabelAdd = useCallback((label: string) => {
    const currentLabels = note.labels || [];
    if (currentLabels.length < 2 && !currentLabels.includes(label)) {
      const newLabels = [...currentLabels, label];
      onUpdateNote(note.id, { labels: newLabels });
    }
  }, [note.id, note.labels, onUpdateNote]);

  const handleRemoveLabel = useCallback((labelToRemove: string) => {
    const currentLabels = note.labels || [];
    const newLabels = currentLabels.filter(label => label !== labelToRemove);
    onUpdateNote(note.id, { labels: newLabels });
  }, [note.id, note.labels, onUpdateNote]);

  const applyImport = useCallback((importContent: string, filename: string) => {
    const importTitle = filename.replace(/\.(txt|pdf|ppt|pptx|doc|docx|xlsx|eml|csv|json|xml|html|md)$/i, '');
    setTitle(importTitle);
    setContent(importContent);
    onUpdateNote(note.id, { title: importTitle, content: importContent });
    // Disable Rich Text on import as per requirements
    setShowRichTextToolbar(false);

    // Auto-generate title & labels for Pro/Team/Creator (fire-and-forget)
    if (isPro || isCreatorBypass) {
      Promise.allSettled([
        generateTitle(importContent),
        generateLabels(importContent),
      ]).then(([titleResult, labelsResult]) => {
        const aiTitle =
          titleResult.status === 'fulfilled' && titleResult.value
            ? titleResult.value
            : importTitle;
        const aiLabels =
          labelsResult.status === 'fulfilled' && labelsResult.value
            ? labelsResult.value
            : undefined;

        // Delay past the 1s debounced save in useNoteContent so this update
        // becomes the final authoritative write and labels are not wiped.
        setTimeout(() => {
          if (currentNoteIdRef.current === note.id) setTitle(aiTitle);
          const updates: Partial<Note> = { title: aiTitle, content: importContent };
          if (aiLabels) updates.labels = aiLabels;
          onUpdateNote(note.id, updates);
          if (aiLabels) {
            toast.success('✨ Title & label berhasil di-generate otomatis.');
          }
        }, 1200);
      });
    }
  }, [note.id, onUpdateNote, setTitle, setContent, isPro, isCreatorBypass]);

  const handleImportFile = useCallback((importContent: string, filename: string) => {
    const hasExistingContent = content.trim().length > 0;
    if (hasExistingContent) {
      setPendingImport({ content: importContent, filename });
      setShowImportDialog(true);
    } else {
      applyImport(importContent, filename);
    }
  }, [content, applyImport]);

  const handleConfirmImport = useCallback(() => {
    if (pendingImport) {
      applyImport(pendingImport.content, pendingImport.filename);
      setPendingImport(null);
    }
    setShowImportDialog(false);
  }, [pendingImport, applyImport]);

  const handleCancelImport = useCallback(() => {
    setPendingImport(null);
    setShowImportDialog(false);
  }, []);

  const handleAudioTranscription = useCallback((transcribedText: string, savedCursorPosition?: number) => {
    // Disable Rich Text on audio transcription as per requirements
    setShowRichTextToolbar(false);

    const textarea = textareaRef.current;
    if (!textarea) {
      // Fallback: append to end if textarea not available
      const newContent = content ? `${content}\n\n${transcribedText}` : transcribedText;
      setContent(newContent);
      onUpdateNote(note.id, { content: newContent });
      return;
    }

    // CRITICAL: Use textarea.value (current content) instead of closure content
    // This prevents stale content when user switches/deletes notes during recording
    const currentContent = textarea.value;

    // Use saved cursor position (from when recording started) if available
    // Otherwise use current cursor position
    const cursorStart = savedCursorPosition !== undefined ? savedCursorPosition : textarea.selectionStart;

    // Validate cursor position is within current content bounds
    const safeCursorStart = Math.min(cursorStart, currentContent.length);

    // Insert transcribed text at saved cursor position
    const beforeCursor = currentContent.substring(0, safeCursorStart);
    const afterCursor = currentContent.substring(safeCursorStart);

    // Smart spacing: insert a single space (not newline) between existing
    // text and the transcription so words don't collide. If the cursor is at
    // the start or after a newline, no extra space is added.
    const needsSpaceBefore = beforeCursor.length > 0 &&
      !beforeCursor.endsWith(' ') &&
      !beforeCursor.endsWith('\n');
    const needsSpaceAfter = afterCursor.length > 0 &&
      !afterCursor.startsWith(' ') &&
      !afterCursor.startsWith('\n');

    const prefix = needsSpaceBefore ? ' ' : '';
    const suffix = needsSpaceAfter ? ' ' : '';

    const newContent = beforeCursor + prefix + transcribedText + suffix + afterCursor;
    const newCursorPosition = beforeCursor.length + prefix.length + transcribedText.length;

    // Update content
    setContent(newContent);
    onUpdateNote(note.id, { content: newContent });

    // Set cursor position after inserted text and focus
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(newCursorPosition, newCursorPosition);
      }
    }, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id, onUpdateNote, setContent]);

  const handleImageTextInsert = useCallback((text: string) => {
    const textarea = textareaRef.current;
    const currentContent = textarea ? textarea.value : content;
    const newContent = currentContent ? `${currentContent}\n\n${text}` : text;
    setContent(newContent);
    onUpdateNote(note.id, { content: newContent });

    // Auto-generate title & labels for Pro/Team/Creator when note has no title/labels
    const needsTitle = !title || title === 'Untitled Note' || title.trim() === '';
    const needsLabels = !note.labels || note.labels.length === 0;
    if ((isPro || isCreatorBypass) && (needsTitle || needsLabels)) {
      const contentForAI = text; // Use OCR text specifically for better relevance
      const promises: Promise<unknown>[] = [];
      if (needsTitle) promises.push(generateTitle(contentForAI));
      if (needsLabels) promises.push(generateLabels(contentForAI));

      Promise.allSettled(promises).then((results) => {
        let idx = 0;
        let aiTitle: string | undefined;
        let aiLabels: string[] | undefined;

        if (needsTitle && results[idx]) {
          const r = results[idx] as PromiseSettledResult<string>;
          if (r.status === 'fulfilled' && r.value) {
            aiTitle = r.value;
          }
          idx++;
        }
        if (needsLabels && results[idx]) {
          const r = results[idx] as PromiseSettledResult<string[]>;
          if (r.status === 'fulfilled' && r.value) {
            aiLabels = r.value;
          }
        }

        if (aiTitle || aiLabels) {
          // Delay past the 1s debounced save in useNoteContent so this update
          // becomes the final authoritative write and labels are not wiped.
          setTimeout(() => {
            const updates: Partial<Note> = { content: newContent };
            if (aiTitle) {
              updates.title = aiTitle;
              if (currentNoteIdRef.current === note.id) setTitle(aiTitle);
            }
            if (aiLabels) { updates.labels = aiLabels; }
            onUpdateNote(note.id, updates);
            toast.success('✨ Title & label berhasil di-generate otomatis dari gambar.');
          }, 1200);
        }
      });
    }
  }, [content, note.id, note.labels, title, onUpdateNote, setContent, setTitle, isPro, isCreatorBypass]);

  const handleCreateNote = useCallback(async () => {
    await onCreateNote();
  }, [onCreateNote]);

  const handleDeleteClick = useCallback(() => {
    setShowDeleteDialog(true);
  }, []);

  const handleConfirmDelete = useCallback(() => {
    onDeleteNote(note.id);
    setShowDeleteDialog(false);
  }, [note.id, onDeleteNote]);

  const handleContentChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setContent(e.target.value);
  }, [setContent]);

  const handleToggleRichText = useCallback(() => {
    if (showRichTextToolbar) {
      // Disabling RTF - show confirmation
      setShowRichTextConfirmDialog(true);
    } else {
      // Enabling RTF — always confirm before toggling in either direction
      setShowRichTextConfirmDialog(true);
    }
  }, [showRichTextToolbar]);

  const handleConfirmToggleRichText = useCallback(() => {
    setShowRichTextToolbar(!showRichTextToolbar);
    setShowRichTextConfirmDialog(false);
  }, [showRichTextToolbar]);

  const replaceContentWithUndo = useCallback((newText: string) => {
    if (showRichTextToolbar) {
      const rtfEditor = document.querySelector('[contentEditable="true"]') as HTMLElement;
      if (rtfEditor) {
        rtfEditor.focus();
        document.execCommand('selectAll', false, undefined);
        document.execCommand('insertText', false, newText);
      }
    } else {
      const textarea = textareaRef.current;
      if (textarea) {
        textarea.focus();
        textarea.select();
        try {
          document.execCommand('insertText', false, newText);
        } catch {
          // ignore error
        }
      }
    }

    // CRITICAL FIX:
    // We MUST ALWAYS update React state regardless of execCommand's success.
    // Native execCommand changes DOM directly without updating React state.
    // If we skip setContent, React reconciliation will reset the textarea back to old state.
    setContent(newText);
    onUpdateNote(note.id, { content: newText });
  }, [showRichTextToolbar, note.id, onUpdateNote, setContent]);

  /**
   * Smart Highlight: Capture current editor selection and invoke writing assistant.
   *
   * Flow:
   * 1. Capture selection from textarea (selectionStart/End) or RTF (window.getSelection)
   * 2. Pass EditorSelection to useNoteContent hook handler
   * 3. Hook validates, routes to partial/full AI call
   * 4. Result is spliced back and applied via replaceContentWithUndo
   */
  const handleWritingAssistantGeneration = useCallback(() => {
    // Step 1: Capture current text selection from the active editor
    let selection: EditorSelection | null = null;

    if (showRichTextToolbar) {
      // Rich Text mode — use window.getSelection()
      selection = getRichTextSelection(content);
    } else {
      // Plain Text mode — use textarea selectionStart/End
      const textarea = textareaRef.current;
      if (textarea) {
        selection = getTextareaSelection(textarea, content);
      }
    }

    // Step 2: Invoke the hook handler with selection + undo callback
    _handleWritingAssistantGeneration(
      (generatedContent) => replaceContentWithUndo(generatedContent),
      selection
    );
  }, [_handleWritingAssistantGeneration, replaceContentWithUndo, showRichTextToolbar, content]);

  const handleCopySummary = useCallback(() => {
    if (summaryPreview) {
      navigator.clipboard.writeText(summaryPreview);
      setIsCopied(true);
      toast.success("Ringkasan berhasil disalin.");
      setTimeout(() => setIsCopied(false), 2000);
    }
  }, [summaryPreview]);

  const handleReplaceSummary = useCallback(() => {
    if (summaryPreview) {
      replaceContentWithUndo(summaryPreview);
      setSummaryPreview(null);
      toast.success("Catatan berhasil diganti dengan ringkasan.");
    }
  }, [summaryPreview, replaceContentWithUndo, setSummaryPreview]);

  // Setup keyboard shortcuts
  useNoteEditorKeyboardShortcuts({
    onCreateNote: handleCreateNote,
    handleTitleGeneration,
    handleLabelGeneration,
    onExportNote: (n) => onExportNote(n, showRichTextToolbar),
    setIsFullScreen,
    isFullScreen,
    toggleDarkMode,
    setIsLabelInputVisible,
    isLabelInputVisible,
    note,
    onDeleteNote: handleDeleteClick,
    onToggleRichText: handleToggleRichText
  });

  return (
    <DropZone onFileImport={handleImportFile} onImageText={handleImageTextInsert} isDarkMode={isDarkMode}>
      <div className={cn(
        "flex flex-col",
        // Always use full screen on mobile, conditionally on desktop
        isMobile || isFullScreen ? "h-screen fixed inset-0 z-50" : "flex-1 h-screen",
        isDarkMode ? 'bg-black text-white' : 'bg-white text-black'
      )}>
        <NoteEditorToolbar
          note={note}
          title={title}
          setTitle={setTitle}
          isGeneratingTitle={isGeneratingTitle}
          handleTitleGeneration={handleTitleGeneration}
          isGeneratingSummary={isGeneratingSummary}
          handleSummaryGeneration={handleSummaryGeneration}
          isGeneratingWriting={isGeneratingWriting}
          handleWritingAssistantGeneration={handleWritingAssistantGeneration}
          isGeneratingLabels={isGeneratingLabels}
          handleLabelGeneration={handleLabelGeneration}
          onExportNote={(n) => onExportNote(n, showRichTextToolbar)}
          onDeleteNote={handleDeleteClick}
          isFullScreen={isFullScreen}
          setIsFullScreen={setIsFullScreen}
          isDarkMode={isDarkMode}
          toggleDarkMode={toggleDarkMode}
          onCreateNote={handleCreateNote}
          onUpdateNote={onUpdateNote}
          setIsLabelInputVisible={setIsLabelInputVisible}
          isLabelInputVisible={isLabelInputVisible}
          onAddLabel={handleManualLabelAdd}
          onRemoveLabel={handleRemoveLabel}
          onImportFile={handleImportFile}
          onAudioTranscription={handleAudioTranscription}
          onImageText={handleImageTextInsert}
          textareaRef={textareaRef}
          onLogout={onLogout}
          onShowSidebar={onShowSidebar}
          isSaving={isSaving}
          isOffline={isOffline}
          showRichTextToolbar={showRichTextToolbar}
          setShowRichTextToolbar={setShowRichTextToolbar}
          onToggleRichText={handleToggleRichText}
          content={content}
          setContent={setContent}
          activeFormats={activeFormats}
          hasTextSelection={hasTextSelection}
        />

        <div className="flex-1 flex flex-col overflow-hidden">
          {note.contentLoaded === false ? (
            <div className="flex-1 p-6 flex flex-col gap-4 max-w-4xl mx-auto w-full mt-4">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-[90%]" />
              <Skeleton className="h-4 w-[95%]" />
              <Skeleton className="h-4 w-[80%]" />
              <Skeleton className="h-4 w-[85%] mt-4" />
              <Skeleton className="h-4 w-[92%]" />
              <Skeleton className="h-4 w-[75%]" />
            </div>
          ) : showRichTextToolbar ? (
            <Suspense fallback={<div className="flex-1 p-4 flex items-center justify-center text-muted-foreground">Memuat editor...</div>}>
              <RichTextEditor
                content={content}
                onChange={setContent}
                isDarkMode={isDarkMode}
                className={isMobile ? "text-base leading-relaxed" : "text-sm"}
                onSelectionChange={handleSelectionChange}
              />
            </Suspense>
          ) : (
            <textarea
              ref={textareaRef}
              className={cn(
                "flex-1 p-4 resize-none outline-hidden w-full border-none",
                "wrap-break-word whitespace-pre-wrap",
                isMobile ? "text-base leading-relaxed" : "text-sm",
                isDarkMode
                  ? 'bg-black text-white placeholder-gray-400'
                  : 'bg-white text-black placeholder-gray-500'
              )}
              value={content}
              onChange={handleContentChange}
              placeholder="Start typing..."
              style={{
                minHeight: '100%',
                wordWrap: 'break-word',
                overflowWrap: 'break-word'
              }}
            />
          )}
        </div>

        <NoteEditorFooter
          content={content}
          timestamp={note.timestamp}
          totalNotes={totalNotes}
          labels={note.labels}
          onRemoveLabel={handleRemoveLabel}
        />

        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Note?</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete "{title}"? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmDelete}>Delete</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showImportDialog} onOpenChange={(open) => { if (!open) handleCancelImport(); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Replace Note Content?</AlertDialogTitle>
              <AlertDialogDescription>
                This note already has content. Importing "{pendingImport?.filename}" will replace the current text. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={handleCancelImport}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleConfirmImport}>Replace</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={showRichTextConfirmDialog} onOpenChange={setShowRichTextConfirmDialog}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {showRichTextToolbar
                  ? "Switch to Plain Text Mode?"
                  : "Switch to Rich Text Mode?"
                }
              </AlertDialogTitle>
              <AlertDialogDescription>
                {showRichTextToolbar
                  ? "This will remove all custom formatting (custom fonts, sizes, spacing). Basic formatting (Bold, Italic, Headings) will be preserved."
                  : "You will enter WYSIWYG mode. Markdown syntax will be hidden and rendered."
                }
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={() => {
                if (showRichTextToolbar) {
                  // Switching TO Plain Text -> Sanitize
                  const cleanContent = sanitizeMarkdown(content);
                  setContent(cleanContent);
                  onUpdateNote(note.id, { content: cleanContent });
                }
                handleConfirmToggleRichText();
              }}>
                {showRichTextToolbar ? "Switch to Plain Text" : "Switch to Rich Text"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {/* Floating Audio Button - Mobile Only */}
        <FloatingAudioButton
          onTranscriptionComplete={handleAudioTranscription}
          textareaRef={textareaRef}
        />

        {/* Product Tour - Desktop Only */}
        {tour.isActive && (
          <ProductTour
            currentStep={tour.currentStep}
            totalSteps={tour.totalSteps}
            onNext={tour.nextStep}
            onPrev={tour.prevStep}
            onSkip={tour.skipTour}
            onComplete={tour.completeTour}
          />
        )}

        {/* AI Summary Preview Dialog */}
        <Dialog open={!!summaryPreview} onOpenChange={(open: boolean) => !open && setSummaryPreview(null)}>
          <DialogContent className="sm:max-w-md max-h-[80vh] flex flex-col z-10000">
            <DialogHeader>
              <DialogTitle>AI Summary Preview</DialogTitle>
              <DialogDescription>
                Berikut adalah ringkasan dari catatan Anda. Anda bisa menyalinnya atau langsung mengganti isi catatan ini.
              </DialogDescription>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto p-4 bg-gray-50 dark:bg-gray-900 rounded-md text-sm border whitespace-pre-wrap">
              {summaryPreview}
            </div>
            <DialogFooter className="sm:justify-between gap-2 mt-4">
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background border border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 h-10 py-2 px-4 w-full sm:w-auto gap-2"
                onClick={handleCopySummary}
              >
                {isCopied ? <Check className="h-4 w-4 text-green-600 dark:text-green-400" /> : <Copy className="h-4 w-4" />}
                <span className={isCopied ? "text-green-600 dark:text-green-400 font-semibold" : ""}>{isCopied ? "Tersalin!" : "Salin"}</span>
              </button>
              <button
                type="button"
                className="inline-flex items-center justify-center rounded-md text-sm font-medium transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none ring-offset-background bg-purple-600 text-white hover:bg-purple-700 h-10 py-2 px-4 w-full sm:w-auto gap-2"
                onClick={handleReplaceSummary}
              >
                <Check className="h-4 w-4" />
                Replace Catatan
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </DropZone>
  );
};

export default NoteEditor;
