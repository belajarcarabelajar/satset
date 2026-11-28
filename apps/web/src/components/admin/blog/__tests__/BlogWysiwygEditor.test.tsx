import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

vi.mock('@/api/blogApi', () => ({
  blogApi: {
    uploadImage: vi.fn().mockResolvedValue('https://example.com/image.png'),
  },
}));

import { BlogWysiwygEditor } from '../BlogWysiwygEditor';

expect.extend(matchers);

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn().mockReturnValue('toast-id'),
  },
}));

const mockEditorChain = {
  focus: vi.fn().mockReturnThis(),
  undo: vi.fn().mockReturnThis(),
  redo: vi.fn().mockReturnThis(),
  toggleBold: vi.fn().mockReturnThis(),
  toggleItalic: vi.fn().mockReturnThis(),
  toggleUnderline: vi.fn().mockReturnThis(),
  toggleStrike: vi.fn().mockReturnThis(),
  setParagraph: vi.fn().mockReturnThis(),
  toggleHeading: vi.fn().mockReturnThis(),
  setTextAlign: vi.fn().mockReturnThis(),
  toggleBulletList: vi.fn().mockReturnThis(),
  toggleOrderedList: vi.fn().mockReturnThis(),
  toggleBlockquote: vi.fn().mockReturnThis(),
  toggleCodeBlock: vi.fn().mockReturnThis(),
  setHorizontalRule: vi.fn().mockReturnThis(),
  extendMarkRange: vi.fn().mockReturnThis(),
  setLink: vi.fn().mockReturnThis(),
  unsetLink: vi.fn().mockReturnThis(),
  setYoutubeVideo: vi.fn().mockReturnThis(),
  setImage: vi.fn().mockReturnThis(),
  insertTable: vi.fn().mockReturnThis(),
  addColumnBefore: vi.fn().mockReturnThis(),
  addColumnAfter: vi.fn().mockReturnThis(),
  deleteColumn: vi.fn().mockReturnThis(),
  addRowBefore: vi.fn().mockReturnThis(),
  addRowAfter: vi.fn().mockReturnThis(),
  deleteRow: vi.fn().mockReturnThis(),
  deleteTable: vi.fn().mockReturnThis(),
  mergeCells: vi.fn().mockReturnThis(),
  splitCell: vi.fn().mockReturnThis(),
  toggleHeaderCell: vi.fn().mockReturnThis(),
  unsetAllMarks: vi.fn().mockReturnThis(),
  clearNodes: vi.fn().mockReturnThis(),
  run: vi.fn().mockReturnThis(),
};

const mockEditor = {
  chain: () => mockEditorChain,
  can: () => ({
    undo: () => true,
    redo: () => true,
  }),
  isActive: vi.fn().mockReturnValue(false),
  getAttributes: vi.fn().mockReturnValue({}),
  getHTML: () => '<p>mock html</p>',
  commands: {
    setContent: vi.fn(),
  },
  storage: {
    characterCount: {
      words: () => 15,
      characters: () => 80,
    },
  },
};

const editorOptions = vi.hoisted(() => ({
  current: null as null | { onUpdate?: (props: { editor: unknown }) => void },
}));

vi.mock('@tiptap/react', () => {
  return {
    useEditor: (options: { onUpdate?: (props: { editor: unknown }) => void }) => {
      editorOptions.current = options;
      return mockEditor;
    },
    EditorContent: (_props: { editor: unknown }) => <div data-testid="mock-editor-content" />,
  };
});

describe('BlogWysiwygEditor Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const defaultProps = {
    content: '<p>Initial content</p>',
    onChange: vi.fn(),
    onWordCountChange: vi.fn(),
    placeholder: 'Tulis blog post di sini...',
    postId: 'post-123',
  };

  it('renders editor content and toolbar buttons', () => {
    render(<BlogWysiwygEditor {...defaultProps} />);

    // Editor component container should render
    expect(screen.getByTestId('mock-editor-content')).toBeInTheDocument();

    // Check formatting buttons exist
    // Tiptap toolbar uses tooltip annotations like "Bold", "Italic", "Align Left", etc.
    // In our mocked TooltipProvider setup, TooltipTrigger elements are inside the toolbar.
    // Let's assert we have multiple buttons in the toolbar.
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(5);
  });

  it('interacts with undo and redo toolbar actions', () => {
    render(<BlogWysiwygEditor {...defaultProps} />);

    // Undo action trigger
    // Let's trigger undo click. Tiptap component handles buttons in toolbar.
    // Let's find button by test or query.
    // Since we know the order or classes, we can query buttons with appropriate icon/title
    // But since they use lucide icons and Tooltip, they are queryable.
    // Let's check that clicking undo button triggers editor undo chain
    const undoButton = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-undo') || btn.innerHTML.includes('undo'));
    expect(undoButton).toBeDefined();

    fireEvent.click(undoButton!);
    expect(mockEditorChain.undo).toHaveBeenCalled();
    expect(mockEditorChain.run).toHaveBeenCalled();
  });

  it('interacts with styling actions like bold and italic', () => {
    render(<BlogWysiwygEditor {...defaultProps} />);

    const boldButton = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-bold') || btn.innerHTML.includes('bold'));
    expect(boldButton).toBeDefined();
    fireEvent.click(boldButton!);
    expect(mockEditorChain.toggleBold).toHaveBeenCalled();

    const italicButton = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-italic') || btn.innerHTML.includes('italic'));
    expect(italicButton).toBeDefined();
    fireEvent.click(italicButton!);
    expect(mockEditorChain.toggleItalic).toHaveBeenCalled();
  });

  it('sends the pending edit when unmounted inside the debounce window', () => {
    vi.useFakeTimers();
    try {
      const onChange = vi.fn();
      const { unmount } = render(<BlogWysiwygEditor {...defaultProps} onChange={onChange} />);

      editorOptions.current?.onUpdate?.({ editor: mockEditor });
      vi.advanceTimersByTime(100);
      expect(onChange).not.toHaveBeenCalled();

      unmount();
      expect(onChange).toHaveBeenCalledTimes(1);
      expect(onChange).toHaveBeenCalledWith('<p>mock html</p>');

      vi.advanceTimersByTime(1000);
      expect(onChange).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
