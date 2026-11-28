import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import TitleEditor from '../TitleEditor';
import type { Note } from '@/hooks/useNotes';

expect.extend(matchers);

// Mock useIsMobile and useViewport
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: vi.fn(() => false),
}));

vi.mock('@/hooks/use-viewport', () => ({
  useViewport: vi.fn(() => ({ isTablet: false })),
}));

const makeNote = (overrides: Partial<Note> = {}): Note => ({
  id: 'note-1',
  title: 'Original Title',
  content: '',
  timestamp: Date.now(),
  pinned: false,
  labels: [],
  archived: false,
  encrypted: true,
  ...overrides,
});

describe('TitleEditor Component', () => {
  it('should render the note title in view mode as a heading', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="Original Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    const heading = screen.getByRole('heading', { level: 1, name: /original title/i });
    expect(heading).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('should fallback to "Untitled Note" if title is empty in view mode', () => {
    const note = makeNote({ title: '' });
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title=""
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    const heading = screen.getByRole('heading', { level: 1, name: /untitled note/i });
    expect(heading).toBeInTheDocument();
  });

  it('should switch to edit mode textarea on heading click', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="Original Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    const heading = screen.getByRole('heading', { level: 1 });
    fireEvent.click(heading);

    const textarea = screen.getByRole('textbox');
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveValue('Original Title');
  });

  it('should call setTitle when editing the title', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="Original Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    // Enter edit mode
    fireEvent.click(screen.getByRole('heading', { level: 1 }));

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'New Edited Title' } });

    expect(setTitle).toHaveBeenCalledWith('New Edited Title');
  });

  it('should call onUpdateNote and exit editing on blur', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="New Edited Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    // Enter edit mode
    fireEvent.click(screen.getByRole('heading', { level: 1 }));

    const textarea = screen.getByRole('textbox');
    fireEvent.blur(textarea);

    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { title: 'New Edited Title' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('should call onUpdateNote and exit editing on Enter key', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="New Edited Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    // Enter edit mode
    fireEvent.click(screen.getByRole('heading', { level: 1 }));

    const textarea = screen.getByRole('textbox');
    fireEvent.keyDown(textarea, { key: 'Enter' });

    expect(onUpdateNote).toHaveBeenCalledWith('note-1', { title: 'New Edited Title' });
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('should revert title to note.title and exit editing on Escape key', () => {
    const note = makeNote();
    const setTitle = vi.fn();
    const handleTitleGeneration = vi.fn();
    const onUpdateNote = vi.fn();

    render(
      <TitleEditor
        note={note}
        title="New Edited Title"
        setTitle={setTitle}
        isGeneratingTitle={false}
        handleTitleGeneration={handleTitleGeneration}
        onUpdateNote={onUpdateNote}
      />
    );

    // Enter edit mode
    fireEvent.click(screen.getByRole('heading', { level: 1 }));

    const textarea = screen.getByRole('textbox');
    fireEvent.keyDown(textarea, { key: 'Escape' });

    expect(setTitle).toHaveBeenCalledWith('Original Title');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});
