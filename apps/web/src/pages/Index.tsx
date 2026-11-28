/**
 * @file Main notes dashboard — the authenticated core of the application.
 *
 * @route /app
 * @access Protected — redirects unauthenticated users to `/auth`.
 * @exports Index — Default page component containing the full note-taking workspace.
 * @see src/components/Sidebar.tsx for the note list sidebar.
 * @see src/components/NoteEditor.tsx for the note editor panel.
 * @see src/hooks/useSupabaseNotes.ts for note CRUD operations.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { Helmet } from 'react-helmet-async';
import Sidebar from '@/components/Sidebar';
import NoteEditor from '@/components/NoteEditor';
import EmptyState from '@/components/EmptyState';
import { useIsMobile } from '@/hooks/use-mobile';
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { useNavigate, useSearchParams } from 'react-router';
import { useSupabaseNotes } from "@/hooks/useSupabaseNotes";
import { Drawer, DrawerContent } from "@/components/ui/drawer";
import OnboardingSurveyDialog from "@/components/OnboardingSurveyDialog";
import { useTheme } from '@/contexts/ThemeContext';
import { useSearchShortcut } from '@/hooks/useSearchShortcut';
import DropZone from '@/components/note-editor/DropZone';
import { processFile } from '@/lib/fileImport';
import { isImageFile, validateImageFile, extractTextFromImage } from '@/utils/imageOCR';
import { toast } from 'sonner';
import { useSubscription } from '@/hooks/useSubscription';
import { generateTitle } from '@/utils/titleGenerator';
import { generateLabels } from '@/utils/labelGenerator';
// Phase 4: Offline sync engine (runs silently — no visible banner)
import { useOfflineSync } from '@/hooks/useOfflineSync';
import { useSyncToast } from '@/hooks/useSyncToast';
import { prepareLogout, clearAllLocalUserData } from '@/lib/offlineCleanup';
import { queryClient } from '@/lib/queryClient';
import { downloadBlob } from "@/lib/pake-utils";

/**
 * Main notes dashboard component.
 *
 * Renders a two-panel layout: a collapsible `Sidebar` for browsing notes and
 * a `NoteEditor` for creating/editing the active note. Handles file drag-and-drop
 * import (DOCX, PDF, images), Telegram inbox polling, and offline sync via
 * `useOfflineSync`. On mobile the editor is shown in a bottom `Drawer`.
 *
 * @route /app
 * @returns The Index (notes workspace) page UI.
 */
const Index = () => {
  const {
    notes,
    activeNoteId,
    setActiveNoteId,
    createNote,
    updateNote,
    deleteNote,
    togglePinned,
    activeNote,
    totalActiveNotes,
    loading: notesLoading,
    hasMore,
    isLoadingMore,
    loadMoreNotes,
    loadAllNotes: _loadAllNotes,
    searchNotes,
  } = useSupabaseNotes();

  const isMobile = useIsMobile();
  const { isPro, isCreatorBypass } = useSubscription();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [hasInitiallyLoaded, setHasInitiallyLoaded] = useState(false);
  // Track if mobile sidebar has ever been opened (for lazy loading optimization)
  const [hasMobileSidebarBeenOpened, setHasMobileSidebarBeenOpened] = useState(false);

  // Ref for search input to enable Ctrl+K shortcut
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Dark mode synced via ThemeContext (single source of truth for both toolbar & profile settings)
  const { resolvedTheme, setMode } = useTheme();
  const isDarkMode = resolvedTheme === 'dark';

  const toggleDarkMode = () => {
    setMode(isDarkMode ? 'light' : 'dark');
  };

  // Global Ctrl+K shortcut to focus search
  useSearchShortcut({
    searchInputRef,
    onExpand: () => {
      // Expand sidebar if collapsed (only for desktop)
      if (!isMobile && sidebarCollapsed) {
        setSidebarCollapsed(false);
      }
      // On mobile, open drawer
      if (isMobile) {
        if (!hasMobileSidebarBeenOpened) {
          setHasMobileSidebarBeenOpened(true);
        }
        setShowMobileSidebar(true);
      }
    }
  });

  // Auto-collapse sidebar on mobile devices and enable full screen
  useEffect(() => {
    if (isMobile) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- guarded: only triggers on mobile breakpoint change
      setSidebarCollapsed(true);
      setIsFullScreen(true);
      setShowMobileSidebar(false);
    }
  }, [isMobile]);

  // Track initial loading state
  useEffect(() => {
    if (!notesLoading && !hasInitiallyLoaded) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- guarded: one-time flag set when loading completes
      setHasInitiallyLoaded(true);
    }
  }, [notesLoading, hasInitiallyLoaded]);

  // Shared note import redirects to /app?note=<id>; open that note once, after the list has loaded.
  const [searchParams] = useSearchParams();
  const requestedNoteId = searchParams.get('note');
  const appliedRequestedNoteRef = useRef<string | null>(null);
  useEffect(() => {
    if (notesLoading || !requestedNoteId) return;
    if (appliedRequestedNoteRef.current === requestedNoteId) return;
    appliedRequestedNoteRef.current = requestedNoteId;
    setActiveNoteId(requestedNoteId);
  }, [notesLoading, requestedNoteId, setActiveNoteId]);

  const handleShowSidebar = () => {
    if (isMobile) {
      // Mark sidebar as opened for lazy loading (first time only)
      if (!hasMobileSidebarBeenOpened) {
        setHasMobileSidebarBeenOpened(true);
      }
      setShowMobileSidebar(true);
    }
  };

  const handleNoteSelect = (id: string) => {
    setActiveNoteId(id);
    if (isMobile) {
      setShowMobileSidebar(false);
    }
  };

  const handleCreateNote = async () => {
    if (isMobile) {
      setShowMobileSidebar(false);
    }
    try {
      await createNote();
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[Index] Failed to create note:', error);
      }
    }
  };

  // Handle export note to text file
  const handleExportNote = (note: { title: string; content: string }, isRichText: boolean = false) => {
    const content = `# ${note.title}\n\n${note.content}`;
    const blob = new Blob([content], { type: 'text/plain' });
    const filename = `${note.title.replace(/\s+/g, '-').toLowerCase()}${isRichText ? '.md' : '.txt'}`;
    
    downloadBlob(blob, filename);
  };

  const handleCloseMobileSidebar = useCallback(() => {
    setShowMobileSidebar(false);
  }, []);

  // Handle file import from EmptyState DropZone (drag-and-drop) — desktop only
  const handleEmptyStateFileImport = useCallback(async (content: string, filename: string): Promise<boolean> => {
    try {
      const newNote = await createNote(filename, content);
      if (!newNote) return false;
      {
        // Auto-generate title & labels for Pro/Team/Creator (fire-and-forget)
        if (isPro || isCreatorBypass) {
          Promise.allSettled([
            generateTitle(content),
            generateLabels(content),
          ]).then(([titleResult, labelsResult]) => {
            const aiTitle =
              titleResult.status === 'fulfilled' && titleResult.value
                ? titleResult.value
                : filename;
            const aiLabels =
              labelsResult.status === 'fulfilled' && labelsResult.value
                ? labelsResult.value
                : undefined;

            // Content is left out so a late AI result cannot overwrite edits made meanwhile.
            const updates: Record<string, unknown> = { title: aiTitle };
            if (aiLabels) updates.labels = aiLabels;
            updateNote(newNote.id, updates);
            if (aiLabels) {
              toast.success('✨ Title & label berhasil di-generate otomatis.');
            }
          });
        }
      }
      return true;
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[Index] Failed to create note from file:', error);
      }
      return false;
    }
  }, [createNote, updateNote, isPro, isCreatorBypass]);

  // Handle image OCR text from EmptyState DropZone — desktop only
  const handleEmptyStateImageText = useCallback(async (text: string): Promise<boolean> => {
    try {
      const newNote = await createNote('Catatan dari gambar', text);
      if (!newNote) return false;
      {
        // Auto-generate title & labels for Pro/Team/Creator (fire-and-forget)
        if (isPro || isCreatorBypass) {
          Promise.allSettled([
            generateTitle(text),
            generateLabels(text),
          ]).then(([titleResult, labelsResult]) => {
            const aiTitle =
              titleResult.status === 'fulfilled' && titleResult.value
                ? titleResult.value
                : undefined;
            const aiLabels =
              labelsResult.status === 'fulfilled' && labelsResult.value
                ? labelsResult.value
                : undefined;

            if (aiTitle || aiLabels) {
              const updates: Record<string, unknown> = {};
              if (aiTitle) updates.title = aiTitle;
              if (aiLabels) updates.labels = aiLabels;
              updateNote(newNote.id, updates);
              toast.success('✨ Title & label berhasil di-generate otomatis dari gambar.');
            }
          });
        }
      }
      return true;
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[Index] Failed to create note from image:', error);
      }
      return false;
    }
  }, [createNote, updateNote, isPro, isCreatorBypass]);

  // Handle voice transcription from EmptyState — desktop & mobile
  const handleEmptyStateVoiceTranscription = useCallback(async (text: string) => {
    try {
      const newNote = await createNote('Catatan dari suara', text);
      if (newNote) {
        toast.success(`Transkripsi berhasil (${text.length} karakter)`);
      }
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[Index] Failed to create note from voice:', error);
      }
    }
  }, [createNote]);

  // Handle file selection via click-to-browse in EmptyState — desktop only
  const handleEmptyStateFileSelect = useCallback(async (file: File) => {
    if (isImageFile(file)) {
      const validationError = validateImageFile(file);
      if (validationError) {
        toast.error(validationError);
        return;
      }
      try {
        const text = await extractTextFromImage(file);
        if (!(await handleEmptyStateImageText(text))) {
          toast.error('Gagal membuat catatan dari gambar.');
          return;
        }
        toast.success(`Teks berhasil diekstrak (${text.length} karakter)`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Gagal memproses gambar.';
        toast.error(message);
      }
    } else {
      try {
        const result = await processFile(file);
        if (!(await handleEmptyStateFileImport(result.content, result.filename))) {
          toast.error(`Gagal membuat catatan dari "${result.filename}".`);
          return;
        }
        toast.success(`"${result.filename}" berhasil diimpor.`);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Gagal membaca file.';
        toast.error(message);
      }
    }
  }, [handleEmptyStateFileImport, handleEmptyStateImageText]);


  const { user, session: _session, isLoading, signOut } = useSupabaseAuth();
  const navigate = useNavigate();

  // Phase 4: Offline sync engine — runs silently in background (no visible UI)
  const { isSyncing, lastPullResult } = useOfflineSync(user?.id ?? null);
  useSyncToast(lastPullResult, isSyncing);

  // Session security: token refresh via supabase implicitly


  // Logout and redirect to auth
  const handleLogout = async () => {
    try {
      if (user?.id) {
        const { pending } = await prepareLogout(user.id);
        let warning: string | null = null;
        if (pending < 0) {
          warning =
            'Status sinkronisasi tidak diketahui. Logout akan menghapus perubahan yang belum tersinkron dari perangkat ini.';
        } else if (pending > 0) {
          warning = `Ada ${pending} perubahan belum tersinkron. Logout akan menghapusnya dari perangkat ini.`;
        }
        if (warning && !window.confirm(warning)) {
          return;
        }
        await clearAllLocalUserData(user.id, queryClient);
      }
      await signOut();
      navigate("/auth");
    } catch (error: unknown) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[Index] Logout error:', error);
      }
      toast.error('Logout gagal, coba lagi');
    }
  };

  // If not logged in, redirect to /auth
  if (!user && !isLoading) {
    navigate("/auth", { replace: true });
    return null;
  }

  // Show loading only on initial load or auth loading
  if (isLoading || (notesLoading && !hasInitiallyLoaded)) {
    return (
      <div className="flex items-center justify-center h-screen bg-white dark:bg-black">
        <span className="text-lg text-gray-500 dark:text-gray-300">Loading...</span>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-white dark:bg-black text-gray-800 dark:text-gray-200 overflow-hidden">
      <Helmet>
        <title>Catatan Saya | Satset Notes</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      {/* Desktop Sidebar */}
      {!isMobile && (
        <Sidebar
          notes={notes}
          activeNoteId={activeNoteId}
          onNoteSelect={handleNoteSelect}
          _onCreateNote={handleCreateNote}
          onDeleteNote={deleteNote}
          onTogglePinned={togglePinned}
          isCollapsed={sidebarCollapsed}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          isDarkMode={isDarkMode}
          isFullScreen={isFullScreen}
          setIsFullScreen={setIsFullScreen}
          hasMore={hasMore}
          isLoadingMore={isLoadingMore}
          onLoadMore={loadMoreNotes}
          searchNotes={searchNotes}
          searchInputRef={searchInputRef}
        />
      )}

      {/* Mobile Sidebar Drawer - Lazy loaded for performance */}
      {isMobile && (
        <Drawer open={showMobileSidebar} onOpenChange={setShowMobileSidebar}>
          <DrawerContent className="h-[80vh]">
            <div className="h-full">
              {/* Only render Sidebar after it has been opened once (lazy loading) */}
              {hasMobileSidebarBeenOpened ? (
                <Sidebar
                  notes={notes}
                  activeNoteId={activeNoteId}
                  onNoteSelect={handleNoteSelect}
                  _onCreateNote={handleCreateNote}
                  onDeleteNote={deleteNote}
                  onTogglePinned={togglePinned}
                  isCollapsed={false}
                  searchQuery={searchQuery}
                  setSearchQuery={setSearchQuery}
                  isDarkMode={isDarkMode}
                  isFullScreen={isFullScreen}
                  setIsFullScreen={setIsFullScreen}
                  hasMore={hasMore}
                  isLoadingMore={isLoadingMore}
                  onLoadMore={loadMoreNotes}
                  searchNotes={searchNotes}
                  isMobile={true}
                  onCloseMobileSidebar={handleCloseMobileSidebar}
                  searchInputRef={searchInputRef}
                />
              ) : (
                <div className="flex items-center justify-center h-full">
                  <span className="text-gray-500 dark:text-gray-400">Loading sidebar...</span>
                </div>
              )}
            </div>
          </DrawerContent>
        </Drawer>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">

        {activeNote ? (
          <NoteEditor
            note={activeNote}
            onUpdateNote={updateNote}
            onDeleteNote={deleteNote}
            onExportNote={handleExportNote}
            isFullScreen={isFullScreen}
            setIsFullScreen={setIsFullScreen}
            isDarkMode={isDarkMode}
            toggleDarkMode={toggleDarkMode}
            onCreateNote={handleCreateNote}
            totalNotes={totalActiveNotes}
            onLogout={handleLogout}
            onShowSidebar={handleShowSidebar}
          />
        ) : (
          !isMobile ? (
            <div className="flex-1 flex flex-col">
              <DropZone
                onFileImport={handleEmptyStateFileImport}
                onImageText={handleEmptyStateImageText}
                isDarkMode={isDarkMode}
              >
                <EmptyState
                  onCreateNote={handleCreateNote}
                  onFileSelect={handleEmptyStateFileSelect}
                  onVoiceTranscription={handleEmptyStateVoiceTranscription}
                  showDropHint
                />
              </DropZone>
            </div>
          ) : (
            <EmptyState
              onCreateNote={handleCreateNote}
              onVoiceTranscription={handleEmptyStateVoiceTranscription}
            />
          )
        )}
      </div>

      {/* Onboarding Survey - shown once for new users */}
      <OnboardingSurveyDialog />
    </div>
  );
};

export default Index;
