import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';
import RichTextToolbar from '../RichTextToolbar';

expect.extend(matchers);

// Mock Dropdown Menu to bypass Radix UI JSDOM constraints
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-menu">{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-trigger">{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-content">{children}</div>,
  DropdownMenuItem: ({ children, onSelect, className }: { children: React.ReactNode; onSelect?: () => void; className?: string }) => (
    <button onClick={onSelect} className={className} data-testid="dropdown-item">
      {children}
    </button>
  ),
  DropdownMenuSeparator: () => <hr data-testid="dropdown-separator" />,
}));

describe('RichTextToolbar Component - Markdown & WYSIWYG Formatting Tests', () => {
  let textareaRef: React.RefObject<HTMLTextAreaElement>;
  let mockOnContentChange: ReturnType<typeof vi.fn>;
  let mockSelection: Partial<Selection>;
  let mockRange: Partial<Range>;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();

    // Create a real HTMLTextAreaElement in JSDOM
    const textarea = document.createElement('textarea');
    document.body.appendChild(textarea);
    textareaRef = { current: textarea };

    mockOnContentChange = vi.fn();

    // Mock Selection and Range API for WYSIWYG tests
    mockRange = {
      setStart: vi.fn(),
      setEnd: vi.fn(),
      collapse: vi.fn(),
      extractContents: vi.fn().mockImplementation(() => document.createDocumentFragment()),
      insertNode: vi.fn(),
      selectNodeContents: vi.fn(),
      collapsed: true,
      commonAncestorContainer: document.createElement('p'),
    };

    mockSelection = {
      rangeCount: 1,
      getRangeAt: vi.fn().mockReturnValue(mockRange),
      removeAllRanges: vi.fn(),
      addRange: vi.fn(),
    };

    vi.stubGlobal('getSelection', () => mockSelection as unknown as Selection);
    window.getSelection = () => mockSelection as unknown as Selection;
    document.createRange = () => mockRange as unknown as Range;
    document.execCommand = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    if (textareaRef.current) {
      document.body.removeChild(textareaRef.current);
    }
  });

  // ─── PART 1: MARKDOWN (TEXTAREA) MODE ───
  describe('Markdown Mode (isWysiwyg = false)', () => {
    it('should render basic formatting buttons', () => {
      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="hello world"
          isWysiwyg={false}
        />
      );

      // Verify formatting buttons exist via roles/titles
      expect(screen.getByTitle(/bold/i)).toBeInTheDocument();
      expect(screen.getByTitle(/italic/i)).toBeInTheDocument();
      expect(screen.getByTitle(/bullet list/i)).toBeInTheDocument();
      expect(screen.getByTitle(/numbered list/i)).toBeInTheDocument();
    });

    it('should wrap selected text in bold formatting (**bold**)', async () => {
      const txt = textareaRef.current!;
      txt.value = 'hello world';
      txt.selectionStart = 6;
      txt.selectionEnd = 11; // 'world'

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="hello world"
          isWysiwyg={false}
        />
      );

      const boldBtn = screen.getByTitle(/bold/i);
      fireEvent.click(boldBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('hello **world**');
    });

    it('should unwrap selection if already formatted in bold', async () => {
      const txt = textareaRef.current!;
      txt.value = 'hello **world**';
      txt.selectionStart = 6;
      txt.selectionEnd = 15; // '**world**'

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="hello **world**"
          isWysiwyg={false}
        />
      );

      const boldBtn = screen.getByTitle(/bold/i);
      fireEvent.click(boldBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('hello world');
    });

    it('should unwrap bold if cursor is within surrounded formatting tokens', async () => {
      const txt = textareaRef.current!;
      txt.value = 'hello **world**';
      txt.selectionStart = 8; // start of 'world'
      txt.selectionEnd = 13; // end of 'world'

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="hello **world**"
          isWysiwyg={false}
        />
      );

      const boldBtn = screen.getByTitle(/bold/i);
      fireEvent.click(boldBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('hello world');
    });

    it('should wrap selected text in italic formatting (*italic*)', async () => {
      const txt = textareaRef.current!;
      txt.value = 'hello world';
      txt.selectionStart = 0;
      txt.selectionEnd = 5; // 'hello'

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="hello world"
          isWysiwyg={false}
        />
      );

      const italicBtn = screen.getByTitle(/italic/i);
      fireEvent.click(italicBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('*hello* world');
    });

    it('should prepend heading prefixes (#) when toggling H1 heading levels', async () => {
      const txt = textareaRef.current!;
      txt.value = 'My Title Line';
      txt.selectionStart = 5;
      txt.selectionEnd = 5;

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="My Title Line"
          isWysiwyg={false}
        />
      );

      const headingTrigger = screen.getByTitle(/heading style/i);
      fireEvent.click(headingTrigger);

      const h1Option = screen.getByText(/heading 1/i);
      fireEvent.click(h1Option);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('# My Title Line');
    });

    it('should toggle Heading OFF if the current line already matches the same Heading level', async () => {
      const txt = textareaRef.current!;
      txt.value = '# Already Header';
      txt.selectionStart = 10;
      txt.selectionEnd = 10;

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="# Already Header"
          isWysiwyg={false}
        />
      );

      const headingTrigger = screen.getByTitle(/heading style/i);
      fireEvent.click(headingTrigger);

      const h1Option = screen.getByText(/heading 1/i);
      fireEvent.click(h1Option);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('Already Header');
    });

    it('should replace Heading level if selected one differs from the current line level', async () => {
      const txt = textareaRef.current!;
      txt.value = '# Header One';
      txt.selectionStart = 5;
      txt.selectionEnd = 5;

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="# Header One"
          isWysiwyg={false}
        />
      );

      const headingTrigger = screen.getByTitle(/heading style/i);
      fireEvent.click(headingTrigger);

      const h2Option = screen.getByText(/heading 2/i);
      fireEvent.click(h2Option);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('## Header One');
    });

    it('should format text as bullet list when unordered-list trigger is clicked', async () => {
      const txt = textareaRef.current!;
      txt.value = 'Item line';
      txt.selectionStart = 3;
      txt.selectionEnd = 3;

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Item line"
          isWysiwyg={false}
        />
      );

      const listBtn = screen.getByTitle(/bullet list/i);
      fireEvent.click(listBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('- Item line');
    });

    it('should remove list prefix when unordered-list trigger is clicked on pre-formatted bullet line', async () => {
      const txt = textareaRef.current!;
      txt.value = '- Item line';
      txt.selectionStart = 5;
      txt.selectionEnd = 5;

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="- Item line"
          isWysiwyg={false}
        />
      );

      const listBtn = screen.getByTitle(/bullet list/i);
      fireEvent.click(listBtn);

      await act(async () => {
        await vi.runAllTimersAsync();
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('Item line');
    });

    it('should support undo/redo stacks and navigate history changes in textarea mode', async () => {
      const txt = textareaRef.current!;
      txt.value = 'Initial';

      const { rerender } = render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Initial"
          isWysiwyg={false}
        />
      );

      // Verify undo/redo start disabled
      const undoBtn = screen.getByTitle(/undo/i);
      const redoBtn = screen.getByTitle(/redo/i);
      expect(undoBtn).toBeDisabled();
      expect(redoBtn).toBeDisabled();

      // Trigger a change to 'Initial modified'
      txt.value = 'Initial modified';
      rerender(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Initial modified"
          isWysiwyg={false}
        />
      );

      // Debounce history timer
      await act(async () => {
        await vi.runAllTimersAsync();
      });

      expect(undoBtn).not.toBeDisabled();
      expect(redoBtn).toBeDisabled();

      // Click Undo
      await act(async () => {
        fireEvent.click(undoBtn);
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('Initial');

      // Click Redo should now be enabled
      rerender(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Initial"
          isWysiwyg={false}
        />
      );
      expect(redoBtn).not.toBeDisabled();

      await act(async () => {
        fireEvent.click(redoBtn);
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('Initial modified');
    });

    it('should support scoped shortcuts Ctrl+Z and Ctrl+Y on textarea', async () => {
      const txt = textareaRef.current!;
      txt.value = 'Initial';

      const { rerender } = render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Initial"
          isWysiwyg={false}
        />
      );

      txt.value = 'Modified';
      rerender(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content="Modified"
          isWysiwyg={false}
        />
      );

      await act(async () => {
        await vi.runAllTimersAsync();
      });

      // Trigger Ctrl+Z keydown event on the textarea
      await act(async () => {
        fireEvent.keyDown(txt, { key: 'z', ctrlKey: true });
      });
      expect(mockOnContentChange).toHaveBeenCalledWith('Initial');
    });
  });

  // ─── PART 2: WYSIWYG MODE ───
  describe('WYSIWYG Mode (isWysiwyg = true)', () => {
    it('should trigger execCommand formatting rules for Bold, Italic, and Lists', () => {
      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content=""
          isWysiwyg={true}
        />
      );

      // Click Bold
      fireEvent.click(screen.getByTitle(/bold/i));
      expect(document.execCommand).toHaveBeenCalledWith('bold', false, '');

      // Click Italic
      fireEvent.click(screen.getByTitle(/italic/i));
      expect(document.execCommand).toHaveBeenCalledWith('italic', false, '');

      // Click Bullet list
      fireEvent.click(screen.getByTitle(/bullet list/i));
      expect(document.execCommand).toHaveBeenCalledWith('insertUnorderedList', false, '');

      // Click Number list
      fireEvent.click(screen.getByTitle(/numbered list/i));
      expect(document.execCommand).toHaveBeenCalledWith('insertOrderedList', false, '');
    });

    it('should apply custom font size styles to collapsed block elements', () => {
      const parentElement = document.createElement('div');
      const paragraph = document.createElement('p');
      parentElement.appendChild(paragraph);
      mockRange.commonAncestorContainer = paragraph;
      mockRange.collapsed = true;

      // Mock DOM edit trigger elements
      const editor = document.createElement('div');
      editor.setAttribute('contenteditable', 'true');
      document.body.appendChild(editor);

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content=""
          isWysiwyg={true}
        />
      );

      const sizeTrigger = screen.getByTitle(/font size/i);
      fireEvent.click(sizeTrigger);

      const largeOption = screen.getByText('18px');
      fireEvent.click(largeOption);

      expect(paragraph.style.fontSize).toBe('18px');

      document.body.removeChild(editor);
    });

    it('should wrap selected text in custom span styles for font size', () => {
      mockRange.collapsed = false;

      const fakeSelectionContent = document.createDocumentFragment();
      const textNode = document.createTextNode('selected text');
      fakeSelectionContent.appendChild(textNode);
      vi.mocked(mockRange.extractContents).mockReturnValue(fakeSelectionContent);

      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content=""
          isWysiwyg={true}
        />
      );

      const sizeTrigger = screen.getByTitle(/font size/i);
      fireEvent.click(sizeTrigger);

      const smallOption = screen.getByText('12px');
      fireEvent.click(smallOption);

      // Verify element wrapping insertNode call
      expect(mockRange.insertNode).toHaveBeenCalled();
    });

    it('should trigger execCommand formatBlock Heading options', () => {
      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content=""
          isWysiwyg={true}
        />
      );

      const headingTrigger = screen.getByTitle(/heading style/i);
      fireEvent.click(headingTrigger);

      const h1Option = screen.getByText(/heading 1/i);
      fireEvent.click(h1Option);

      expect(document.execCommand).toHaveBeenCalledWith('formatBlock', false, 'H1');
    });

    it('should forward undo/redo buttons to document.execCommand in WYSIWYG', () => {
      render(
        <RichTextToolbar
          textareaRef={textareaRef}
          onContentChange={mockOnContentChange}
          content=""
          isWysiwyg={true}
        />
      );

      const undoBtn = screen.getByTitle(/undo/i);
      fireEvent.click(undoBtn);
      expect(document.execCommand).toHaveBeenCalledWith('undo');

      const redoBtn = screen.getByTitle(/redo/i);
      fireEvent.click(redoBtn);
      expect(document.execCommand).toHaveBeenCalledWith('redo');
    });
  });
});
