import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import NoteEditor from '../NoteEditor';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// --- Mocks ---
const subscription = vi.hoisted(() => ({ isPro: false, isCreatorBypass: false }));
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => subscription,
}));

vi.mock('@/hooks/useTour', () => ({
  useTour: () => ({
    isActive: false,
    currentStep: 0,
    totalSteps: 5,
    nextStep: vi.fn(),
    prevStep: vi.fn(),
    skipTour: vi.fn(),
    completeTour: vi.fn(),
  }),
}));

vi.mock('../note-editor/NoteEditorToolbar', () => ({
  default: ({ title, setTitle, setContent, onImportFile, onImageText }: {
    title: string;
    setTitle: (title: string) => void;
    setContent: (content: string) => void;
    onImportFile: (text: string, fileName: string) => void;
    onImageText: (text: string) => void;
  }) => (
    <div data-testid="mock-toolbar">
      <span data-testid="toolbar-title">{title}</span>
      <button onClick={() => setTitle('New Title')}>Change Title</button>
      <button onClick={() => setContent('New Content')}>Change Content</button>
      <button onClick={() => onImportFile('Imported text', 'file.txt')}>Import File</button>
      <button onClick={() => onImageText('Scanned text')}>Image Text</button>
    </div>
  ),
}));

vi.mock('../note-editor/NoteEditorFooter', () => ({
  default: ({ content, timestamp }: { content?: string; timestamp?: number }) => (
    <div data-testid="mock-footer">
      <span>Footer Content Length: {content?.length || 0}</span>
      <span>Timestamp: {timestamp}</span>
    </div>
  ),
}));

// Mock DropZone since it requires context/refs sometimes
vi.mock('../note-editor/DropZone', () => ({
  default: ({ children }: { children?: React.ReactNode }) => <div data-testid="mock-dropzone">{children}</div>,
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
    },
    from: vi.fn(),
    functions: {
      invoke: vi.fn(),
    }
  },
}));

vi.mock('@/utils/labelGenerator', () => ({
  generateLabels: vi.fn(),
}));

vi.mock('@/utils/titleGenerator', () => ({
  generateTitle: vi.fn(),
}));

describe('NoteEditor Integration Tests', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const mockNote = {
    id: 'note-1',
    title: 'Test Note',
    content: 'Initial content',
    timestamp: 1234567890,
    pinned: false,
    labels: ['test'],
  };

  const defaultProps = {
    note: mockNote,
    onUpdateNote: vi.fn(),
    onDeleteNote: vi.fn(),
    onExportNote: vi.fn(),
    isFullScreen: false,
    setIsFullScreen: vi.fn(),
    isDarkMode: false,
    toggleDarkMode: vi.fn(),
    onCreateNote: vi.fn(),
    totalNotes: 5,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(query => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(), // Deprecated
        removeListener: vi.fn(), // Deprecated
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  it('renders the editor orchestrator components', () => {
    render(<NoteEditor {...defaultProps} />);
    
    // Dropzone wrap
    expect(screen.getByTestId('mock-dropzone')).toBeInTheDocument();
    
    // Toolbar
    expect(screen.getByTestId('mock-toolbar')).toBeInTheDocument();
    
    // Textarea (Plain text editor by default)
    const textarea = screen.getByPlaceholderText('Start typing...');
    expect(textarea).toBeInTheDocument();
    expect(textarea).toHaveValue('Initial content');
    
    // Footer
    expect(screen.getByTestId('mock-footer')).toBeInTheDocument();
  });

  it('updates content state when textarea changes', () => {
    render(<NoteEditor {...defaultProps} />);
    
    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'Updated from textarea' } });
    
    expect(textarea).toHaveValue('Updated from textarea');
  });

  describe('AI results after a note switch', () => {
    const emptyNote = { ...mockNote, title: 'Untitled Note', content: '', labels: [] };
    const otherNote = { ...mockNote, id: 'note-2', title: 'Other Note', content: 'Other content' };

    beforeEach(async () => {
      subscription.isPro = true;
      vi.useFakeTimers();
      const { generateTitle } = await import('@/utils/titleGenerator');
      const { generateLabels } = await import('@/utils/labelGenerator');
      vi.mocked(generateTitle).mockResolvedValue('AI Title');
      vi.mocked(generateLabels).mockResolvedValue(['ai']);
    });

    afterEach(() => {
      subscription.isPro = false;
      vi.useRealTimers();
    });

    it.each([
      ['Import File', { title: 'AI Title', content: 'Imported text', labels: ['ai'] }],
      ['Image Text', { title: 'AI Title', content: 'Scanned text', labels: ['ai'] }],
    ])('%s writes the AI result to the note that started it', async (button, expected) => {
      const onUpdateNote = vi.fn();
      const { rerender } = render(<NoteEditor {...defaultProps} note={emptyNote} onUpdateNote={onUpdateNote} />);

      fireEvent.click(screen.getByText(button));
      await act(async () => {});
      rerender(<NoteEditor {...defaultProps} note={otherNote} onUpdateNote={onUpdateNote} />);
      act(() => { vi.advanceTimersByTime(1500); });

      expect(onUpdateNote).toHaveBeenCalledWith('note-1', expected);
      expect(onUpdateNote).not.toHaveBeenCalledWith('note-2', expect.anything());
      expect(screen.getByTestId('toolbar-title')).toHaveTextContent('Other Note');
    });
  });

  it('passes updated state to footer and toolbar', () => {
    render(<NoteEditor {...defaultProps} />);
    
    // Initially content length is 15 ('Initial content')
    expect(screen.getByText('Footer Content Length: 15')).toBeInTheDocument();
    
    // Toolbar changing content
    const changeContentBtn = screen.getByText('Change Content');
    fireEvent.click(changeContentBtn);
    
    // Textarea should reflect the change from toolbar
    const textarea = screen.getByPlaceholderText('Start typing...');
    expect(textarea).toHaveValue('New Content');
    
    // Footer should reflect the new content length (11 for 'New Content')
    expect(screen.getByText('Footer Content Length: 11')).toBeInTheDocument();
  });
});
