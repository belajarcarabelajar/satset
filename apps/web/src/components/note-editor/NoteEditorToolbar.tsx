/**
 * @file NoteEditorToolbar.tsx
 * @description Main toolbar for the note editor. Adapts its layout to three
 * breakpoints — mobile, tablet, and desktop — each with a different
 * arrangement of controls.
 *
 * **Desktop**: single row with title on the left and all action icons on the
 * right, plus an optional collapsible {@link RichTextToolbar} below.
 *
 * **Tablet**: two rows — a top row of generation/action icons and a bottom
 * row with the title. A floating audio recorder button is fixed to the
 * bottom-right corner. Secondary actions are in {@link TabletToolbarDropdown}.
 *
 * **Mobile**: two rows — a top row with sidebar toggle, subscription badge,
 * status, and action icons, and a bottom row with the title. Secondary actions
 * are in {@link MobileToolbarDropdown}.
 *
 * Also manages the {@link ShareNoteDialog} open state and delegates content
 * changes from {@link RichTextToolbar} back to `setContent`.
 *
 * @module components/note-editor
 */

import { Note } from '@/hooks/useNotes';
import TitleEditor from './TitleEditor';
import LabelManager from './LabelManager';
import ToolbarActions from './ToolbarActions';
import MobileToolbarDropdown from './MobileToolbarDropdown';
import TabletToolbarDropdown from './TabletToolbarDropdown';
import StatusIndicator from './StatusIndicator';
import ProfileMenu from '../ProfileMenu';
import NotificationBell from '../notifications/NotificationBell';
import { useIsMobile } from '@/hooks/use-mobile';
import { useViewport } from '@/hooks/use-viewport';
import RichTextToolbar from './RichTextToolbar';
import { Menu, Type, Wand2, Sparkles, Share2, Plus, Maximize, Minimize } from 'lucide-react';
import { SubscriptionBadge } from './SubscriptionBadge';
import { ShareNoteDialog } from './ShareNoteDialog';
import { useSubscription } from '@/hooks/useSubscription';
import { useState } from 'react';
import AudioRecorder from '@/components/AudioRecorder';

/** Props for the {@link NoteEditorToolbar} component. */
interface NoteEditorToolbarProps {
  /** The currently active note. */
  note: Note;
  /** Controlled title value. */
  title: string;
  /** Updates the local title state. */
  setTitle: (title: string) => void;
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
  /** Persists partial note updates. */
  onUpdateNote: (id: string, updates: Partial<Note>) => void;
  /** Shows or hides the inline label input. */
  setIsLabelInputVisible: (visible: boolean) => void;
  /** Whether the inline label input is currently shown. */
  isLabelInputVisible: boolean;
  /** Adds a label to the note. */
  onAddLabel: (label: string) => void;
  /** Removes a label from the note. */
  onRemoveLabel: (label: string) => void;
  /** Called with imported file content. */
  onImportFile: (content: string, filename: string) => void;
  /** Called with audio transcription text and optional cursor position. */
  onAudioTranscription: (text: string, cursorPosition?: number) => void;
  /** Called with OCR-extracted image text. */
  onImageText: (text: string) => void;
  /** Ref to the plain-text textarea, forwarded to the audio recorder. */
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
  /** Callback to log the user out; forwarded to {@link ProfileMenu}. */
  onLogout?: () => void;
  /** Shows the mobile sidebar overlay. */
  onShowSidebar?: () => void;
  /** Whether a save is currently in progress. */
  isSaving?: boolean;
  /** Whether the user is offline. */
  isOffline?: boolean;
  /** Whether a save error has occurred. */
  hasError?: boolean;
  /** Whether the rich-text formatting toolbar is currently visible. */
  showRichTextToolbar: boolean;
  /** Shows or hides the rich-text toolbar. */
  setShowRichTextToolbar: (show: boolean) => void;
  /** Toggles the rich-text mode. */
  onToggleRichText: () => void;
  /** Current note content (passed to the rich-text toolbar). */
  content: string;
  /** Updates the note content. */
  setContent: (content: string) => void;
  /** Active formatting state reported by {@link RichTextEditor}. */
  activeFormats?: {
    blockType: string;
    fontSize: string;
    lineHeight: string;
  };
  /** Whether text is currently selected in the editor (enables Smart Highlight). */
  hasTextSelection?: boolean;
}

/**
 * NoteEditorToolbar renders the top toolbar of the note editor with adaptive
 * layouts for mobile, tablet, and desktop viewports. It composes
 * {@link TitleEditor}, {@link LabelManager}, {@link ToolbarActions},
 * {@link MobileToolbarDropdown}, {@link TabletToolbarDropdown},
 * {@link RichTextToolbar}, {@link StatusIndicator}, {@link SubscriptionBadge},
 * {@link ShareNoteDialog}, and profile/notification components.
 */
const NoteEditorToolbar = ({
  note,
  title,
  setTitle,
  isGeneratingTitle,
  handleTitleGeneration,
  isGeneratingSummary,
  handleSummaryGeneration,
  isGeneratingWriting,
  handleWritingAssistantGeneration,
  isGeneratingLabels,
  handleLabelGeneration,
  onExportNote,
  onDeleteNote,
  isFullScreen,
  setIsFullScreen,
  isDarkMode,
  toggleDarkMode,
  onCreateNote,
  onUpdateNote,
  setIsLabelInputVisible,
  isLabelInputVisible,
  onAddLabel,
  onRemoveLabel,
  onImportFile,
  onAudioTranscription,
  onImageText,
  textareaRef,
  onLogout,
  onShowSidebar,
  isSaving = false,
  isOffline = false,
  hasError = false,
  showRichTextToolbar,
  setShowRichTextToolbar: _setShowRichTextToolbar,
  onToggleRichText,
  content,
  setContent,
  activeFormats,
  hasTextSelection = false,
}: NoteEditorToolbarProps) => {
  const isMobile = useIsMobile();
  const { isTablet } = useViewport();
  const { isTeam } = useSubscription();
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false);

  const handleSidebarToggle = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Use pointer events for faster, more reliable touch response on mobile.
    // preventDefault() stops the subsequent 300 ms synthetic click from also firing.
    e.preventDefault();
    if (onShowSidebar) {
      onShowSidebar();
    }
  };

  const handleContentChange = (newContent: string) => {
    setContent(newContent);
  };

  return (
    <div className={`${isDarkMode ? 'bg-black' : 'bg-white'} border-b border-gray-200 dark:border-gray-700`}>
      {isMobile ? (
        // Mobile Layout - Split into two rows
        <div className="flex flex-col px-4 py-3 gap-3 w-full">
          {/* Top Row: Toolbar actions, badge, status, profile */}
          <div
            className="flex items-center justify-between overflow-x-auto scrollbar-hide w-full gap-2"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* Left side actions */}
            <div className="flex items-center gap-2 shrink-0">
              {onShowSidebar && (
                <button
                  onPointerDown={handleSidebarToggle}
                  className="shrink-0 p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded transition-colors flex items-center justify-center min-w-[40px] min-h-[40px]"
                  title="Show sidebar"
                  aria-label="Show sidebar"
                  type="button"
                  style={{
                    touchAction: 'manipulation',
                    WebkitTapHighlightColor: 'transparent'
                  }}
                >
                  <Menu className="h-5 w-5" />
                </button>
              )}
              <SubscriptionBadge />
              <div className="hidden xs:flex">
                <StatusIndicator
                  isGeneratingTitle={isGeneratingTitle}
                  isGeneratingLabels={isGeneratingLabels}
                  isSaving={isSaving}
                  isOffline={isOffline}
                  hasError={hasError}
                />
              </div>
            </div>

            {/* Filler space */}
            <div className="flex-1 min-w-2"></div>

            {/* Right side actions */}
            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              <button
                onClick={handleTitleGeneration}
                disabled={isGeneratingTitle}
                className="p-1.5 xs:p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors disabled:opacity-50 text-black dark:text-white"
                title="Generate Title"
                type="button"
              >
                <Wand2 className={`h-4 w-4 xs:h-5 xs:w-5 ${isGeneratingTitle ? 'animate-pulse text-purple-600' : ''}`} />
              </button>

              <button
                onClick={handleLabelGeneration}
                disabled={isGeneratingLabels}
                className="p-1.5 xs:p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors disabled:opacity-50 text-black dark:text-white"
                title="Generate Labels"
                type="button"
              >
                <Sparkles className={`h-4 w-4 xs:h-5 xs:w-5 ${isGeneratingLabels ? 'animate-pulse text-purple-600' : ''}`} />
              </button>

              {/* Share button moved into MobileToolbarDropdown for Team plan */}
              <MobileToolbarDropdown
                note={note}
                isGeneratingSummary={isGeneratingSummary}
                handleSummaryGeneration={handleSummaryGeneration}
                isGeneratingWriting={isGeneratingWriting}
                handleWritingAssistantGeneration={handleWritingAssistantGeneration}
                onExportNote={onExportNote}
                onDeleteNote={onDeleteNote}
                isDarkMode={isDarkMode}
                toggleDarkMode={toggleDarkMode}
                onCreateNote={onCreateNote}
                onImportFile={onImportFile}
                onImageText={onImageText}
                isTeam={isTeam}
                onShareNote={() => setIsShareDialogOpen(true)}
                hasTextSelection={hasTextSelection}
              />
              <NotificationBell />
              <ProfileMenu onLogout={onLogout} />
            </div>
          </div>

          {/* Bottom Row: Title Editor */}
          <div className="flex-1 w-full flex min-w-0 px-1">
            <TitleEditor
              note={note}
              title={title}
              setTitle={setTitle}
              isGeneratingTitle={isGeneratingTitle}
              handleTitleGeneration={handleTitleGeneration}
              onUpdateNote={onUpdateNote}
            />
          </div>
        </div>
      ) : isTablet ? (
        // Tablet Layout — Single top row (all tools + profile) then title below
        <>
          <div className="flex flex-col">
            {/* Top Row: badge + status + tools | spacer | ⋮ bell profile */}
            <div
              className="flex items-center justify-between px-4 py-3 overflow-x-auto scrollbar-hide gap-2"
              style={{ WebkitOverflowScrolling: 'touch' }}
            >
              {/* Left side: badge + status + generation tools */}
              <div className="flex items-center gap-2 shrink-0">
                <SubscriptionBadge />

                <StatusIndicator
                  isGeneratingTitle={isGeneratingTitle}
                  isGeneratingLabels={isGeneratingLabels}
                  isSaving={isSaving}
                  isOffline={isOffline}
                  hasError={hasError}
                />

                <div className="w-px h-4 bg-gray-200 dark:bg-zinc-700 mx-1" />

                <button
                  onClick={handleTitleGeneration}
                  disabled={isGeneratingTitle}
                  className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors disabled:opacity-50 text-black dark:text-white"
                  title="Generate Title"
                  type="button"
                >
                  <Wand2 className={`h-4 w-4 ${isGeneratingTitle ? 'animate-pulse text-purple-600' : ''}`} />
                </button>

                <button
                  onClick={handleLabelGeneration}
                  disabled={isGeneratingLabels}
                  className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors disabled:opacity-50 text-black dark:text-white"
                  title="Generate Labels"
                  type="button"
                >
                  <Sparkles className={`h-4 w-4 ${isGeneratingLabels ? 'animate-pulse text-purple-600' : ''}`} />
                </button>

                <button
                  onClick={onCreateNote}
                  className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors text-black dark:text-white"
                  title="Create new note"
                  type="button"
                >
                  <Plus className="h-4 w-4" />
                </button>

                <button
                  onClick={() => setIsFullScreen(!isFullScreen)}
                  className="p-1.5 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors text-black dark:text-white"
                  title={isFullScreen ? 'Exit fullscreen' : 'Fullscreen'}
                  type="button"
                >
                  {isFullScreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
                </button>
              </div>

              {/* Spacer */}
              <div className="flex-1 min-w-2" />

              {/* Right side: three-dot + bell + profile */}
              <div className="flex items-center gap-2 shrink-0">
                <TabletToolbarDropdown
                  note={note}
                  isDarkMode={isDarkMode}
                  toggleDarkMode={toggleDarkMode}
                  isGeneratingSummary={isGeneratingSummary}
                  handleSummaryGeneration={handleSummaryGeneration}
                  isGeneratingWriting={isGeneratingWriting}
                  handleWritingAssistantGeneration={handleWritingAssistantGeneration}
                  onExportNote={onExportNote}
                  onImportFile={onImportFile}
                  onDeleteNote={onDeleteNote}
                  onImageText={onImageText}
                  isTeam={isTeam}
                  onShareNote={() => setIsShareDialogOpen(true)}
                  hasTextSelection={hasTextSelection}
                />
                <NotificationBell />
                <ProfileMenu onLogout={onLogout} />
              </div>
            </div>

            {/* Title row below (max 2 lines wrap) */}
            <div className="px-4 pb-3">
              <div className="max-h-16 overflow-hidden">
                <TitleEditor
                  note={note}
                  title={title}
                  setTitle={setTitle}
                  isGeneratingTitle={isGeneratingTitle}
                  handleTitleGeneration={handleTitleGeneration}
                  onUpdateNote={onUpdateNote}
                />
              </div>
            </div>
          </div>

          {/* Floating voice/transcription — bottom-right (tablet only) */}
          <div className="fixed bottom-24 right-8 z-40">
            <div className="flex items-center gap-1 bg-white dark:bg-gray-800 rounded-full shadow-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
              <AudioRecorder onTranscriptionComplete={onAudioTranscription} textareaRef={textareaRef} />
            </div>
          </div>
        </>
      ) : (
        // Desktop Layout - Single row
        <div className="flex flex-col">
          <div
            className="flex items-center justify-between p-4 overflow-x-auto scrollbar-hide gap-2"
            style={{ WebkitOverflowScrolling: 'touch' }}
          >
            {/* Left side: Title only */}
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <TitleEditor
                note={note}
                title={title}
                setTitle={setTitle}
                isGeneratingTitle={isGeneratingTitle}
                handleTitleGeneration={handleTitleGeneration}
                onUpdateNote={onUpdateNote}
              />
            </div>

            {/* Right side: Status | Label + RichText + Actions + Bell + Profile */}
            <div className="flex items-center gap-2">
              <SubscriptionBadge />
              <StatusIndicator
                isGeneratingTitle={isGeneratingTitle}
                isGeneratingLabels={isGeneratingLabels}
                isSaving={isSaving}
                isOffline={isOffline}
                hasError={hasError}
              />

              <div className="w-px h-4 bg-gray-200 dark:bg-zinc-700 mx-1" />

              <LabelManager
                note={note}
                isLabelInputVisible={isLabelInputVisible}
                setIsLabelInputVisible={setIsLabelInputVisible}
                onAddLabel={onAddLabel}
                onRemoveLabel={onRemoveLabel}
              />

              {isTeam && (
                <button
                  data-tour="share-note"
                  onClick={() => setIsShareDialogOpen(true)}
                  className={`p-1 rounded transition-colors ${isDarkMode ? 'hover:bg-zinc-800 text-white' : 'hover:bg-gray-200 text-black'}`}
                  title="Share Notebook"
                >
                  <Share2 className="h-5 w-5" />
                </button>
              )}

              {/* Rich Text Toggle - Desktop Only */}
              <button
                data-tour="rich-text-toggle"
                onClick={onToggleRichText}
                className={`p-1 rounded transition-colors ${showRichTextToolbar
                  ? (isDarkMode ? 'bg-zinc-800 text-white' : 'bg-gray-200 text-black')
                  : (isDarkMode ? 'hover:bg-zinc-800 text-gray-400' : 'hover:bg-gray-100 text-gray-500')
                  }`}
                title={showRichTextToolbar ? "Disable Rich Text Formatting" : "Enable Rich Text Formatting"}
              >
                <Type className="h-5 w-5" />
              </button>

              <ToolbarActions
                note={note}
                isGeneratingLabels={isGeneratingLabels}
                handleLabelGeneration={handleLabelGeneration}
                onExportNote={onExportNote}
                onDeleteNote={onDeleteNote}
                isFullScreen={isFullScreen}
                setIsFullScreen={setIsFullScreen}
                isDarkMode={isDarkMode}
                toggleDarkMode={toggleDarkMode}
                onCreateNote={onCreateNote}
                isGeneratingTitle={isGeneratingTitle}
                handleTitleGeneration={handleTitleGeneration}
                isGeneratingSummary={isGeneratingSummary}
                handleSummaryGeneration={handleSummaryGeneration}
                isGeneratingWriting={isGeneratingWriting}
                handleWritingAssistantGeneration={handleWritingAssistantGeneration}
                onImportFile={onImportFile}
                onAudioTranscription={onAudioTranscription}
                onImageText={onImageText}
                textareaRef={textareaRef}
                onLogout={onLogout}
                hasTextSelection={hasTextSelection}
              />

              {/* Notification Bell - Always visible on desktop */}
              <NotificationBell />

              {/* Profile Menu - Always visible on desktop */}
              <ProfileMenu onLogout={onLogout} />
            </div>
          </div>

          {/* Rich Text Toolbar */}
          {showRichTextToolbar && textareaRef && !isMobile && (
            <RichTextToolbar
              textareaRef={textareaRef}
              content={content}
              onContentChange={handleContentChange}
              isWysiwyg={true}
              activeFormats={activeFormats}
            />
          )}
        </div>
      )}

      {isShareDialogOpen && (
        <ShareNoteDialog
          isOpen={isShareDialogOpen}
          onOpenChange={setIsShareDialogOpen}
          noteId={note.id}
          noteTitle={title || 'Untitled Note'}
          noteContent={content}
        />
      )}
    </div>
  );
};

export default NoteEditorToolbar;
