/**
 * @file useNoteContent.ts
 * @description Custom hook that manages the local editing state for a single
 * note and orchestrates all AI content-generation actions.
 *
 * **State management**
 * - Maintains local `title` and `content` state as the source of truth while
 *   the user is editing the note.
 * - Syncs from the parent `note` prop only when switching to a different note,
 *   or when the content arrives from a lazy-load (paginated list fetch) and
 *   the user has not yet made local edits.
 * - Debounces persisting changes to the server (via `onUpdateNote`) by 1 s to
 *   avoid excessive writes on every keystroke.
 * - Guards against overwriting encrypted notes that could not be decrypted
 *   (content equals `UNREADABLE_MARKER`).
 *
 * **AI generation**
 * - `handleTitleGeneration`: generates a title from the current content.
 * - `handleSummaryGeneration`: generates a summary and stores it in
 *   `summaryPreview` for display in a confirmation dialog.
 * - `handleWritingAssistantGeneration`: improves the full note or, in Smart
 *   Highlight mode, only the selected text range.
 *
 * @module components/note-editor
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Note } from '@/hooks/useNotes';
import { UNREADABLE_MARKER } from '@/hooks/useNotesFetcher';
import { useE2ee } from '@/hooks/useE2ee';
import { generateTitle } from '@/utils/titleGenerator';
import { generateSummary } from '@/utils/summaryGenerator';
import { generateWritingAssistant } from '@/utils/writingAssistantGenerator';
import { saveDraft, loadDraft, clearDraft, type DraftKey } from '@/lib/noteDraftStorage';
import { toast } from 'sonner';

/** Props accepted by the {@link useNoteContent} hook. */
interface UseNoteContentProps {
  /** The note currently open in the editor. */
  note: Note;
  /** Persists a partial note update to the backend. */
  onUpdateNote: (id: string, updates: Partial<Note>) => Promise<boolean> | void;
}

/**
 * Selection info passed from the editor component for Smart Highlight.
 * The editor component is responsible for capturing this from the DOM selection.
 */
export interface EditorSelection {
  /** The selected/highlighted text */
  text: string;
  /** Start character offset in the plain text content */
  startOffset: number;
  /** End character offset in the plain text content */
  endOffset: number;
}

/**
 * useNoteContent manages all editable state for the currently open note,
 * including debounced auto-save, lazy-content sync, and AI generation
 * handlers (title, summary, writing assistant / Smart Highlight).
 *
 * @param props.note - The note to edit.
 * @param props.onUpdateNote - Callback to persist partial updates.
 * @returns Local state values, setters, AI loading flags, and action handlers.
 *
 * @example
 * ```tsx
 * const { title, content, setContent, handleTitleGeneration } =
 *   useNoteContent({ note, onUpdateNote });
 * ```
 */
const isDraftValid = (draft: ReturnType<typeof loadDraft>, note: Note): boolean => {
  if (!draft) return false;
  const isNewer = draft.savedAt > note.timestamp;
  const isServerEmptyDraftHasContent =
    draft.savedAt >= note.timestamp &&
    ((note.content === '' && draft.content !== '') ||
      (note.title === 'Untitled Note' && draft.title !== 'Untitled Note'));
  return isNewer || isServerEmptyDraftHasContent;
};

/**
 * Locates a selection inside the markdown content. Rich Text offsets come from rendered
 * text, so they are trusted only when they point at the selected text; otherwise the text
 * must occur exactly once in the content.
 */
const resolveSelection = (selection: EditorSelection, content: string): EditorSelection | null => {
  const { text, startOffset, endOffset } = selection;
  if (startOffset >= 0 && endOffset <= content.length && content.slice(startOffset, endOffset) === text) {
    return selection;
  }
  const index = content.indexOf(text);
  if (index === -1 || index !== content.lastIndexOf(text)) return null;
  return { text, startOffset: index, endOffset: index + text.length };
};

export const useNoteContent = ({ note, onUpdateNote }: UseNoteContentProps) => {
  // Inside E2eeGate drafts are v3 under the DEK; outside it they keep the legacy keyless path.
  const { dek, keyId } = useE2ee();
  const draftKey = useMemo<DraftKey | null>(() => (dek && keyId ? { dek, keyId } : null), [dek, keyId]);

  // Check for a pending localStorage draft on initial mount. A keyed draft is read
  // asynchronously by the effect further down.
  const initialDraft = draftKey ? null : loadDraft(note.id);
  const hasValidInitialDraft = isDraftValid(initialDraft, note);

  const [title, setTitle] = useState(hasValidInitialDraft ? initialDraft!.title : note.title);
  const [content, setContent] = useState(hasValidInitialDraft ? initialDraft!.content : note.content);
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);
  const [isGeneratingWriting, setIsGeneratingWriting] = useState(false);

  // Track which note we're editing to detect note switches
  const currentNoteIdRef = useRef(note.id);
  // Track pending save to avoid overwriting with stale parent state
  const pendingSaveRef = useRef(hasValidInitialDraft);
  const saveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  // contentFromServerRef is true when the full content has been loaded from the
  // server. It starts false for notes fetched from the paginated list (no content
  // column), and flips to true once the lazy-load full-fetch completes.
  // We use note.contentLoaded (set by the fetcher) as the authoritative signal,
  // NOT content !== '' — empty notes are legitimately empty and must not be
  // treated as "not yet loaded".
  const contentFromServerRef = useRef(hasValidInitialDraft || note.contentLoaded !== false);

  // Keyed draft reads and writes are async, so they run in order on one chain: a clear
  // queued after a write can never be undone by that write finishing late.
  const draftChainRef = useRef<Promise<void>>(Promise.resolve());
  // True while a keyed draft is being read; the unchanged-state branch must not clear it meanwhile.
  const draftLoadPendingRef = useRef(false);
  const noteRef = useRef(note);
  const latestEditRef = useRef({ title, content });
  useEffect(() => {
    noteRef.current = note;
    latestEditRef.current = { title, content };
  });

  const queueDraft = useCallback((op: () => void | Promise<void>) => {
    draftChainRef.current = draftChainRef.current.then(op).catch((error: unknown) => {
      if (import.meta.env.DEV) console.debug('[useNoteContent] Draft storage failed:', error);
    });
  }, []);

  const persistDraft = useCallback(
    (id: string, draftTitle: string, draftContent: string) => {
      if (draftKey) queueDraft(() => saveDraft(id, draftTitle, draftContent, draftKey));
      else saveDraft(id, draftTitle, draftContent);
    },
    [draftKey, queueDraft],
  );

  const dropDraft = useCallback(
    (id: string) => {
      if (draftKey) queueDraft(() => clearDraft(id));
      else clearDraft(id);
    },
    [draftKey, queueDraft],
  );

  useEffect(() => {
    if (!draftKey) return;
    let cancelled = false;
    const noteId = note.id;
    draftLoadPendingRef.current = true;
    queueDraft(async () => {
      const draft = await loadDraft(noteId, draftKey);
      if (cancelled) return;
      draftLoadPendingRef.current = false;
      const current = noteRef.current;
      const edited =
        latestEditRef.current.title !== current.title || latestEditRef.current.content !== current.content;
      // An edit made while the draft was decrypting wins; its own save writes a fresh draft.
      if (edited) return;
      if (isDraftValid(draft, current)) {
        setTitle(draft!.title);
        setContent(draft!.content);
        pendingSaveRef.current = true;
        contentFromServerRef.current = true;
      } else if (draft) {
        clearDraft(noteId);
      }
    });
    return () => {
      cancelled = true;
      draftLoadPendingRef.current = false;
    };
  }, [note.id, draftKey, queueDraft]);

  // Sync from parent when switching to a different note, or when content
  // arrives from a lazy-load (paginated list → full fetch).
  // Also recover a localStorage draft if it is newer than what the server returned.
  // The note the sync effect last saw; noteRef already points at the new note during a switch.
  const previousNoteRef = useRef(note);
  useEffect(() => {
    const previousNote = previousNoteRef.current;
    previousNoteRef.current = note;
    if (currentNoteIdRef.current !== note.id) {
      // A switch inside the debounce window would otherwise drop the previous note's save.
      if (pendingSaveRef.current) {
        const edit = latestEditRef.current;
        const updates: Partial<Note> = {};
        if (edit.title !== previousNote.title) updates.title = edit.title;
        if (edit.content !== previousNote.content) updates.content = edit.content;
        const unreadable = edit.title === UNREADABLE_MARKER || edit.content === UNREADABLE_MARKER;
        if (!unreadable && Object.keys(updates).length > 0) {
          const previousId = previousNote.id;
          void Promise.resolve(onUpdateNote(previousId, updates)).then((result) => {
            if (result !== false) dropDraft(previousId);
          });
        }
      }
      // Switching to a different note - sync from parent
      currentNoteIdRef.current = note.id;
      // Use contentLoaded flag as the authoritative signal: content may be
      // legitimately empty, so content !== '' is not a reliable indicator.
      contentFromServerRef.current = note.contentLoaded !== false;
      setTitle(note.title);
      setContent(note.content);
      pendingSaveRef.current = false;
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }

      // Attempt draft recovery — if a localStorage draft exists for the new
      // note and is newer than the server timestamp, restore it.
      // A keyed draft is restored by the async effect above instead.
      const draft = draftKey ? null : loadDraft(note.id);
      if (isDraftValid(draft, note)) {
        setTitle(draft!.title);
        setContent(draft!.content);
        pendingSaveRef.current = true;
        contentFromServerRef.current = true;
      }
    } else if (!contentFromServerRef.current && note.contentLoaded !== false && !pendingSaveRef.current) {
      // Content was lazy-loaded from server (paginated list → full fetch).
      // note.contentLoaded flipped to true: sync from parent since local state
      // is still the initial empty placeholder and the user hasn't made edits.
      contentFromServerRef.current = true;
      setTitle(note.title);
      setContent(note.content);
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    }
    // Don't sync title/content from parent for the same note after content is loaded
    // — local state is source of truth during editing
  }, [note, note.id, note.title, note.content, note.contentLoaded, note.timestamp, draftKey, onUpdateNote, dropDraft]);

  // Debounced save effect — also writes a localStorage draft on every change
  // so content is recoverable if the session disconnects unexpectedly.
  useEffect(() => {
    // Only save if there are actual changes
    if (title === note.title && content === note.content) {
      pendingSaveRef.current = false;
      if (!draftLoadPendingRef.current) dropDraft(note.id);

      // We MUST clear the timeout if we return early, otherwise a pending 
      // save from a previous render might still fire!
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      return;
    }

    // Never auto-save the [Unreadable] marker — it would permanently
    // overwrite the original encrypted content in the database.
    if (content === UNREADABLE_MARKER || title === UNREADABLE_MARKER) {
      return;
    }

    pendingSaveRef.current = true;
    // User made an edit — mark content as established so the lazy-load
    // sync in the effect above won't overwrite user changes.
    contentFromServerRef.current = true;

    // Persist the draft on every edit: a keyed draft is encrypted asynchronously, which
    // cannot finish inside beforeunload or pagehide.
    persistDraft(note.id, title, content);

    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
    }

    saveTimeoutRef.current = setTimeout(async () => {
      const updates: Partial<Note> = {};
      if (title !== note.title) updates.title = title;
      if (content !== note.content) updates.content = content;
      
      if (Object.keys(updates).length > 0) {
        const savedId = note.id;
        const result = await onUpdateNote(savedId, updates);
        // A later edit or a note switch owns the pending flag and the draft by now.
        const latest = latestEditRef.current;
        const unchanged =
          currentNoteIdRef.current === savedId && latest.title === title && latest.content === content;
        if (result !== false && unchanged) {
          pendingSaveRef.current = false;
          dropDraft(savedId);
        }
      } else {
        pendingSaveRef.current = false;
        dropDraft(note.id);
      }
    }, 300);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, [title, content, note.id, note.title, note.content, onUpdateNote, persistDraft, dropDraft]);

  // Flush any pending save immediately when the page is about to unload,
  // and persist a localStorage draft as a last-resort fallback.
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (pendingSaveRef.current) {
        // Best-effort immediate save to the server
        const updates: Partial<Note> = {};
        if (title !== note.title) updates.title = title;
        if (content !== note.content) updates.content = content;
        
        if (Object.keys(updates).length > 0) {
          onUpdateNote(note.id, updates);
        }
        // Also keep the localStorage draft in case the server call is cut short. A keyed
        // draft was already written on the last edit; a sync write here would be plaintext.
        if (!draftKey) saveDraft(note.id, title, content);
      }
    };

    // `beforeunload` does NOT fire when the page enters the Back/Forward Cache
    // (bfcache).  `pagehide` fires for both regular navigations AND bfcache
    // entries, so it is used here as a belt-and-suspenders guard: if the page
    // is frozen into bfcache with unsaved changes, we ensure the localStorage
    // draft is written so content survives if the user closes the tab after
    // returning via a bfcache restore.  We skip the server network call for
    // bfcache entries (`event.persisted === true`) because async network
    // requests initiated during bfcache freeze are unreliable and may prevent
    // the page from being cached at all.
    const handlePageHide = (event: PageTransitionEvent) => {
      if (event.persisted && pendingSaveRef.current && !draftKey) {
        try {
          saveDraft(note.id, title, content);
        } catch (error: unknown) {
          if (import.meta.env.DEV) {
            console.debug('[useNoteContent] Failed to save draft on bfcache entry:', error);
          }
        }
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [note.id, note.title, note.content, title, content, onUpdateNote, draftKey]);

  const handleTitleGeneration = useCallback(async () => {
    if (!content || isGeneratingTitle) return;

    setIsGeneratingTitle(true);
    const startId = note.id;
    try {
      const generatedTitle = await generateTitle(content);
      // After a note switch the title belongs to the note that asked, not the open one.
      if (currentNoteIdRef.current === startId) setTitle(generatedTitle);
      void onUpdateNote(startId, { title: generatedTitle });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", '[useNoteContent] Error generating title:', error);
      }
      toast.error(error instanceof Error ? error.message : "Gagal membuat Title");
    } finally {
      setIsGeneratingTitle(false);
    }
  }, [content, isGeneratingTitle, note.id, onUpdateNote]);

  const [summaryPreview, setSummaryPreview] = useState<string | null>(null);

  const handleSummaryGeneration = useCallback(async () => {
    if (!content || isGeneratingSummary) return;

    setIsGeneratingSummary(true);
    try {
      const generatedSummary = await generateSummary(content);
      // Instead of appending directly, set it to state for preview dialog
      setSummaryPreview(generatedSummary);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal membuat ringkasan.");
    } finally {
      setIsGeneratingSummary(false);
    }
  }, [content, isGeneratingSummary]);

  /**
   * Smart Highlight Writing Assistant handler.
   *
   * Supports two modes:
   * 1. Full mode (no selection): processes the entire note content
   * 2. Smart Highlight mode (with selection): processes only the highlighted text,
   *    then splices the improved text back into the full content
   *
   * @param onSuccess - Optional callback with the new full content (for undo stack support)
   * @param selection - Optional editor selection for Smart Highlight mode.
   *                    If provided and valid, only the selected text is processed by AI.
   *                    If omitted or empty, the entire content is processed.
   */
  const handleWritingAssistantGeneration = useCallback(async (
    onSuccess?: (text: string) => void,
    selection?: EditorSelection | null
  ) => {
    if (!content || isGeneratingWriting) return;

    let target: EditorSelection | null = null;
    if (selection && selection.text.trim().length > 0) {
      target = resolveSelection(selection, content);
      if (!target) {
        toast.error("Teks yang disorot tidak ditemukan di catatan. Coba sorot ulang.");
        return;
      }
    }
    const hasValidSelection = target !== null;

    const startId = note.id;
    setIsGeneratingWriting(true);
    try {
      const result = await generateWritingAssistant({
        fullContent: content,
        selectedText: target ? target.text : null,
        selectionMeta: target ? {
          startOffset: target.startOffset,
          endOffset: target.endOffset,
        } : null,
      });

      // Handle both legacy string return and new WritingAssistantResult
      let newContent: string;
      if (typeof result === 'string') {
        newContent = result;
      } else {
        newContent = result.mergedContent;
      }

      // Replace content with improved writing or trigger callback for undo stack support
      if (currentNoteIdRef.current !== startId) {
        // The editor shows another note now; save the result to the note it was made for.
        void onUpdateNote(startId, { content: newContent });
      } else if (onSuccess) {
        onSuccess(newContent);
      } else {
        setContent(newContent);
        void onUpdateNote(startId, { content: newContent });
      }

      // Contextual success message based on mode
      if (hasValidSelection) {
        toast.success("✨ Bagian yang disorot berhasil disempurnakan.");
      } else {
        toast.success("Tulisan berhasil disempurnakan.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Gagal menyempurnakan tulisan.");
    } finally {
      setIsGeneratingWriting(false);
    }
  }, [content, isGeneratingWriting, note.id, onUpdateNote]);

  return {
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
    handleWritingAssistantGeneration
  };
};
