import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useNoteContent } from '../useNoteContent';
import type { Note } from '@/hooks/useNotes';
import { saveDraft, loadDraft, clearDraft } from '@/lib/noteDraftStorage';
import { generateTitle } from '@/utils/titleGenerator';
import { generateWritingAssistant } from '@/utils/writingAssistantGenerator';
import { toast } from 'sonner';

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Mock AI generators — not relevant for content sync tests
vi.mock('@/utils/titleGenerator', () => ({
  generateTitle: vi.fn(),
}));
vi.mock('@/utils/summaryGenerator', () => ({
  generateSummary: vi.fn(),
}));
vi.mock('@/utils/writingAssistantGenerator', () => ({
  generateWritingAssistant: vi.fn(),
}));
// Mock useNotesFetcher to avoid Supabase client import chain
vi.mock('@/hooks/useNotesFetcher', () => ({
  UNREADABLE_MARKER: '[Unreadable]',
}));
// Mock noteDraftStorage for isolated testing
vi.mock('@/lib/noteDraftStorage', () => ({
  saveDraft: vi.fn(),
  loadDraft: vi.fn(() => null),
  clearDraft: vi.fn(),
}));

const makeNote = (overrides: Partial<Note> = {}): Note => {
  const content = overrides.content ?? '';
  return {
    id: 'note-1',
    title: 'Test Note',
    content,
    timestamp: Date.now(),
    pinned: false,
    labels: [],
    archived: false,
    encrypted: true,
    contentLoaded: overrides.contentLoaded ?? (content !== ''),
    ...overrides,
  };
};

describe('useNoteContent', () => {
  let onUpdateNote: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useFakeTimers();
    onUpdateNote = vi.fn();
    vi.mocked(loadDraft).mockReset().mockReturnValue(null);
    vi.mocked(saveDraft).mockReset();
    vi.mocked(clearDraft).mockReset();
    vi.mocked(generateTitle).mockReset();
    vi.mocked(generateWritingAssistant).mockReset();
    vi.mocked(toast.error).mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should initialize with note content', () => {
    const note = makeNote({ content: 'Hello world' });
    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    expect(result.current.content).toBe('Hello world');
    expect(result.current.title).toBe('Test Note');
  });

  it('should sync content when note switches to a different note', () => {
    const note1 = makeNote({ id: 'note-1', content: 'Content 1' });
    const note2 = makeNote({ id: 'note-2', title: 'Note 2', content: 'Content 2' });

    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note1 } }
    );

    expect(result.current.content).toBe('Content 1');

    rerender({ note: note2 });

    expect(result.current.content).toBe('Content 2');
    expect(result.current.title).toBe('Note 2');
  });

  it('should sync lazy-loaded content from parent for the same note', () => {
    // Simulate paginated list fetch (no content column)
    const noteWithoutContent = makeNote({ content: '' });

    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: noteWithoutContent } }
    );

    expect(result.current.content).toBe('');

    // Simulate full fetch completing — parent passes note with actual content
    const noteWithContent = makeNote({ content: 'Lazy loaded content' });
    rerender({ note: noteWithContent });

    expect(result.current.content).toBe('Lazy loaded content');
  });

  it('should NOT overwrite content to empty via debounced save after lazy-load', () => {
    // This is the core bug scenario:
    // 1. Note loaded from paginated list (no content)
    // 2. Full fetch populates content
    // 3. Debounced save should NOT fire with empty content

    const noteWithoutContent = makeNote({ content: '' });

    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: noteWithoutContent } }
    );

    expect(result.current.content).toBe('');

    // Full fetch arrives with actual content
    const noteWithContent = makeNote({ content: 'Real encrypted content' });
    rerender({ note: noteWithContent });

    expect(result.current.content).toBe('Real encrypted content');

    // Advance past debounce timer — no save should fire since content matches parent
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateNote).not.toHaveBeenCalled();
  });

  it('should preserve user edits when they type before lazy-load arrives', () => {
    const noteWithoutContent = makeNote({ content: '' });

    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: noteWithoutContent } }
    );

    // User starts typing before content is fetched
    act(() => {
      result.current.setContent('User typed this');
    });

    // Advance debounce — save should fire with user's content
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(onUpdateNote).toHaveBeenCalledWith('note-1', {
      content: 'User typed this',
    });

    onUpdateNote.mockClear();

    // Lazy-load arrives AFTER user edit — should NOT overwrite user content
    const noteWithContent = makeNote({ content: 'Original server content' });
    rerender({ note: noteWithContent });

    // Content should remain as user typed (pendingSaveRef prevents overwrite)
    expect(result.current.content).toBe('User typed this');
  });

  it('should debounce saves when user edits content', () => {
    const note = makeNote({ content: 'Initial content' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('Updated content');
    });

    // Before debounce fires
    expect(onUpdateNote).not.toHaveBeenCalled();

    // After debounce fires
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(onUpdateNote).toHaveBeenCalledWith('note-1', {
      content: 'Updated content',
    });
  });

  it('should not save when content matches parent (no changes)', () => {
    const note = makeNote({ content: 'Same content' });

    renderHook(() => useNoteContent({ note, onUpdateNote }));

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(onUpdateNote).not.toHaveBeenCalled();
  });

  it('should NOT auto-save when content is [Unreadable]', () => {
    // Simulate a note where content decryption failed
    const note = makeNote({ content: '[Unreadable]' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    // User edits the title (which would normally trigger a save)
    act(() => {
      result.current.setTitle('Edited Title');
    });

    // Advance past debounce
    act(() => {
      vi.advanceTimersByTime(2000);
    });

    // Save should NOT have fired because content is [Unreadable]
    expect(onUpdateNote).not.toHaveBeenCalled();
  });

  it('should save draft to localStorage on content change', () => {
    const note = makeNote({ content: 'Initial content' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('User edit');
    });

    expect(saveDraft).toHaveBeenCalledWith('note-1', 'Test Note', 'User edit');
  });

  it('should clear draft after debounced save completes', () => {
    const note = makeNote({ content: 'Initial content' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('Changed');
    });

    // After debounce fires, the draft should be cleared
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    expect(clearDraft).toHaveBeenCalledWith('note-1');
  });

  it('should recover draft on note switch if draft is newer than server', () => {
    const futureTs = Date.now() + 60_000;
    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Draft Title',
      content: 'Draft Content',
      savedAt: futureTs,
    });

    const note = makeNote({
      id: 'note-1',
      content: 'Server content',
      timestamp: Date.now() - 60_000,
    });

    renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note } }
    );

    // Switch to a different note first so that switching back triggers recovery
    const note2 = makeNote({ id: 'note-2', content: 'Other' });

    // Re-mock for note-1 recovery when we switch back
    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Draft Title',
      content: 'Draft Content',
      savedAt: futureTs,
    });

    renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note2 } }
    );

    // Now switch to note-1 which has a newer draft
    const noteBack = makeNote({
      id: 'note-1',
      content: 'Server content',
      timestamp: Date.now() - 60_000,
    });

    // Create hook that starts with note2 then switches to noteBack
    vi.mocked(loadDraft).mockImplementation((id: string) => {
      if (id === 'note-1') {
        return {
          title: 'Draft Title',
          content: 'Draft Content',
          savedAt: futureTs,
        };
      }
      return null;
    });

    const { result: result3, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note2 } }
    );

    rerender({ note: noteBack });

    expect(result3.current.title).toBe('Draft Title');
    expect(result3.current.content).toBe('Draft Content');
  });

  it('should recover draft on initial mount if draft is newer than server timestamp', () => {
    const futureTs = Date.now() + 1000;
    const note = makeNote({
      id: 'note-1',
      title: 'Server Title',
      content: 'Server content',
      timestamp: Date.now() - 60_000,
    });

    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Recovered Draft Title',
      content: 'Recovered Draft Content',
      savedAt: futureTs,
    });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    expect(result.current.title).toBe('Recovered Draft Title');
    expect(result.current.content).toBe('Recovered Draft Content');
  });

  it('should recover draft on initial mount if server has empty content and the draft is as new as the note', () => {
    const note = makeNote({
      id: 'note-1',
      title: 'Untitled Note',
      content: '',
      timestamp: 1_700_000_000_000,
    });

    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Typed Note Title',
      content: 'Typed Note Content',
      savedAt: 1_700_000_000_000,
    });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    expect(result.current.title).toBe('Typed Note Title');
    expect(result.current.content).toBe('Typed Note Content');
  });

  it('should NOT restore a draft older than an emptied server note', () => {
    const note = makeNote({
      id: 'note-1',
      title: 'Server Title',
      content: '',
      contentLoaded: true,
      timestamp: 1_700_000_060_000,
    });
    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Server Title',
      content: 'Old draft content',
      savedAt: 1_700_000_000_000,
    });

    const { result } = renderHook(() => useNoteContent({ note, onUpdateNote }));

    expect(result.current.content).toBe('');
  });

  it('should NOT restore a draft older than an untitled server note', () => {
    const note = makeNote({
      id: 'note-1',
      title: 'Untitled Note',
      content: 'Server content',
      timestamp: 1_700_000_060_000,
    });
    vi.mocked(loadDraft).mockReturnValueOnce({
      title: 'Old draft title',
      content: 'Server content',
      savedAt: 1_700_000_000_000,
    });

    const { result } = renderHook(() => useNoteContent({ note, onUpdateNote }));

    expect(result.current.title).toBe('Untitled Note');
  });

  it('applies a generated title only to the note that requested it', async () => {
    let resolveTitle!: (t: string) => void;
    vi.mocked(generateTitle).mockImplementationOnce(
      () => new Promise<string>((resolve) => { resolveTitle = resolve; }),
    );
    const note1 = makeNote({ id: 'note-1', title: 'First', content: 'Content 1' });
    const note2 = makeNote({ id: 'note-2', title: 'Second', content: 'Content 2' });
    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note1 } },
    );

    let pending!: Promise<void>;
    act(() => { pending = result.current.handleTitleGeneration(); });
    rerender({ note: note2 });
    await act(async () => { resolveTitle('AI Title'); await pending; });

    expect(result.current.title).toBe('Second');
    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { title: 'AI Title' });
    expect(onUpdateNote).not.toHaveBeenCalledWith('note-2', expect.anything());
  });

  it('applies writing assistant output only to the note that requested it', async () => {
    let resolveWriting!: (t: string) => void;
    vi.mocked(generateWritingAssistant).mockImplementationOnce(
      () => new Promise((resolve) => { resolveWriting = resolve as (t: string) => void; }),
    );
    const note1 = makeNote({ id: 'note-1', content: 'Content 1' });
    const note2 = makeNote({ id: 'note-2', content: 'Content 2' });
    const onSuccess = vi.fn();
    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note1 } },
    );

    let pending!: Promise<void>;
    act(() => { pending = result.current.handleWritingAssistantGeneration(onSuccess); });
    rerender({ note: note2 });
    await act(async () => { resolveWriting('Better 1'); await pending; });

    expect(onSuccess).not.toHaveBeenCalled();
    expect(result.current.content).toBe('Content 2');
    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { content: 'Better 1' });
  });

  it('maps a rich text selection onto the markdown content before sending offsets', async () => {
    vi.mocked(generateWritingAssistant).mockResolvedValueOnce('done');
    // Rendered text "bold text" hides the two leading asterisks of "**bold** text".
    const note = makeNote({ content: '**bold** text' });
    const { result } = renderHook(() => useNoteContent({ note, onUpdateNote }));

    await act(async () => {
      await result.current.handleWritingAssistantGeneration(vi.fn(), {
        text: 'bold',
        startOffset: 0,
        endOffset: 4,
      });
    });

    expect(generateWritingAssistant).toHaveBeenCalledWith({
      fullContent: '**bold** text',
      selectedText: 'bold',
      selectionMeta: { startOffset: 2, endOffset: 6 },
    });
  });

  it('refuses a selection whose text cannot be located in the content', async () => {
    const note = makeNote({ content: 'one two one' });
    const { result } = renderHook(() => useNoteContent({ note, onUpdateNote }));

    await act(async () => {
      await result.current.handleWritingAssistantGeneration(vi.fn(), {
        text: 'one',
        startOffset: 1,
        endOffset: 4,
      });
    });

    expect(generateWritingAssistant).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it('keeps the draft when an edit lands while an older save is in flight', async () => {
    let resolveSave!: (ok: boolean) => void;
    onUpdateNote.mockImplementationOnce(
      () => new Promise<boolean>((resolve) => { resolveSave = resolve; }),
    );
    const note = makeNote({ content: 'Initial' });
    const { result } = renderHook(() => useNoteContent({ note, onUpdateNote }));

    act(() => { result.current.setContent('First edit'); });
    act(() => { vi.advanceTimersByTime(300); });
    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { content: 'First edit' });

    act(() => { result.current.setContent('Second edit'); });
    vi.mocked(clearDraft).mockClear();
    await act(async () => { resolveSave(true); });

    expect(clearDraft).not.toHaveBeenCalled();
  });

  it('sends the pending edit of the previous note when switching inside the debounce window', () => {
    const note1 = makeNote({ id: 'note-1', content: 'Content 1' });
    const note2 = makeNote({ id: 'note-2', content: 'Content 2' });
    const { result, rerender } = renderHook(
      ({ note }) => useNoteContent({ note, onUpdateNote }),
      { initialProps: { note: note1 } },
    );

    act(() => { result.current.setContent('Edited 1'); });
    rerender({ note: note2 });

    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { content: 'Edited 1' });
  });

  it('should flush pending save on beforeunload', () => {
    const note = makeNote({ content: 'Initial' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('Unsaved change');
    });

    // Trigger beforeunload before debounce fires
    const event = new Event('beforeunload');
    window.dispatchEvent(event);

    // The onUpdateNote should have been called immediately
    expect(onUpdateNote).toHaveBeenCalledWith('note-1', {
      content: 'Unsaved change',
    });
    // Draft should also be saved
    expect(saveDraft).toHaveBeenCalledWith('note-1', 'Test Note', 'Unsaved change');
  });

  it('should save draft on pagehide when entering bfcache (persisted=true)', () => {
    const note = makeNote({ content: 'Initial' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('Bfcache change');
    });

    // Simulate page entering bfcache — beforeunload does NOT fire in this case
    const event = new Event('pagehide') as PageTransitionEvent;
    Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event);

    // Draft should be saved to localStorage so content survives bfcache eviction
    expect(saveDraft).toHaveBeenCalledWith('note-1', 'Test Note', 'Bfcache change');
    // No Supabase network call during bfcache freeze — only draft flush
    expect(onUpdateNote).not.toHaveBeenCalled();
  });

  it('should NOT save draft on pagehide when it is a real navigation (persisted=false)', () => {
    const note = makeNote({ content: 'Initial' });

    const { result } = renderHook(() =>
      useNoteContent({ note, onUpdateNote })
    );

    act(() => {
      result.current.setContent('Navigation change');
    });

    // Clear mocks that may have been called by the saveDraft in the debounced effect
    vi.clearAllMocks();

    // Simulate regular page unload (not bfcache)
    const event = new Event('pagehide') as PageTransitionEvent;
    Object.defineProperty(event, 'persisted', { value: false });
    window.dispatchEvent(event);

    // pagehide with persisted=false should not trigger the bfcache-specific draft save
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it('should NOT save draft on pagehide when there are no pending saves', () => {
    const note = makeNote({ content: 'Initial' });

    renderHook(() => useNoteContent({ note, onUpdateNote }));

    // No content changes — pendingSaveRef.current is false

    const event = new Event('pagehide') as PageTransitionEvent;
    Object.defineProperty(event, 'persisted', { value: true });
    window.dispatchEvent(event);

    expect(saveDraft).not.toHaveBeenCalled();
  });
});
