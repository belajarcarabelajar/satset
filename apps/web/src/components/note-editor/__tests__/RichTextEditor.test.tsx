import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';
import RichTextEditor from '../RichTextEditor';
import DOMPurify from 'dompurify';

expect.extend(matchers);

// Mock react-router / use-mobile
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: vi.fn().mockReturnValue(false),
}));

// Mock markdown converter
const mockMarkdownToHtml = vi.fn();
const mockHtmlToMarkdown = vi.fn();
const textOf = (html: string): string =>
  new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
vi.mock('@/utils/markdownConverter', () => ({
  markdownToHtml: (md: string) => mockMarkdownToHtml(md),
  htmlToMarkdown: (html: string) => mockHtmlToMarkdown(html),
  sanitizeMarkdown: (md: string) => md,
}));

describe('RichTextEditor Component - Comprehensive Integration & Security Tests', () => {
  let mockOnChange: ReturnType<typeof vi.fn>;
  let mockSelectionChange: ReturnType<typeof vi.fn>;
  let mockSelection: Partial<Selection>;
  let mockRange: Partial<Range>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnChange = vi.fn();
    mockSelectionChange = vi.fn();

    // Reset Markdown to HTML defaults dynamically
    mockMarkdownToHtml.mockImplementation((md) => {
      if (md.includes('**')) {
        return `<p><strong>${md.replace(/\*\*/g, '')}</strong></p>`;
      }
      const linkMatch = md.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        return `<p><a href="${linkMatch[2]}">${linkMatch[1]}</a></p>`;
      }
      return `<p>${md}</p>`;
    });

    mockHtmlToMarkdown.mockImplementation((html) => {
      if (html.includes('<strong>')) {
        return `**${textOf(html)}**`;
      }
      const hrefMatch = html.match(/href="([^"]+)"/);
      if (hrefMatch) {
        const text = textOf(html);
        return `[${text}](${hrefMatch[1]})`;
      }
      return textOf(html);
    });

    // Mock Selection and Range API
    mockRange = {
      setStart: vi.fn(),
      setEnd: vi.fn(),
      collapse: vi.fn(),
      startContainer: document.createTextNode(''),
      startOffset: 0,
      endContainer: document.createTextNode(''),
      endOffset: 0,
    };

    mockSelection = {
      rangeCount: 1,
      getRangeAt: vi.fn().mockReturnValue(mockRange),
      anchorNode: document.createTextNode(''),
      anchorOffset: 0,
      focusNode: document.createTextNode(''),
      focusOffset: 0,
      isCollapsed: true,
      removeAllRanges: vi.fn(),
      addRange: vi.fn(),
      collapseToEnd: vi.fn(),
    };

    vi.stubGlobal('getSelection', () => mockSelection as unknown as Selection);
    window.getSelection = () => mockSelection as unknown as Selection;
    document.createRange = () => mockRange as unknown as Range;
    document.execCommand = vi.fn();
    window.prompt = vi.fn();
    window.open = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should render content as HTML initially', () => {
    const { container } = render(
      <RichTextEditor
        content="hello world"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]');
    expect(editor).toBeInTheDocument();
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(editor?.innerHTML).toContain('hello world');
  });

  it('should handle markdown changes and trigger onChange', () => {
    const { container } = render(
      <RichTextEditor
        content="hello world"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    editor.innerHTML = '<p><strong>new test</strong></p>';
    fireEvent.input(editor);

    expect(mockOnChange).toHaveBeenCalledWith('**new test**');
  });

  it('should cancel update loop if content matches last emitted markdown (echo cancellation)', () => {
    const { container, rerender } = render(
      <RichTextEditor
        content="test echo"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    editor.innerHTML = '<p>test echo updated</p>';
    fireEvent.input(editor);
    expect(mockOnChange).toHaveBeenCalledWith('test echo updated');

    // Rerender with the same string that was just emitted
    rerender(
      <RichTextEditor
        content="test echo updated"
        onChange={mockOnChange}
      />
    );

    expect(editor.innerHTML).toBe('<p>test echo updated</p>');
  });

  it('should force target="_blank" and rel="noopener noreferrer" on external links via DOMPurify post-hook', async () => {
    render(
      <RichTextEditor
        content="[link](https://google.com)"
        onChange={mockOnChange}
      />
    );

    const link = screen.getByRole('link', { name: 'link' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('should support safe HTML paste and sanitize content', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    
    // Construct paste event
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '<div onclick="alert(1)">safe pasted content</div>';
          if (type === 'text/plain') return 'safe pasted content';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    expect(document.execCommand).toHaveBeenCalledWith(
      'insertHTML',
      false,
      '<div>safe pasted content</div>'
    );
  });

  it('should convert pasted markdown plain-text into rich HTML', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '';
          if (type === 'text/plain') return '**pasted markdown**';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    expect(document.execCommand).toHaveBeenCalledWith(
      'insertHTML',
      false,
      '<p><strong>pasted markdown</strong></p>'
    );
  });

  it('should linkify plain-text pasted containing URLs', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    
    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '';
          if (type === 'text/plain') return 'visit https://google.com now';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    expect(document.execCommand).toHaveBeenCalledWith(
      'insertHTML',
      false,
      'visit <a href="https://google.com" target="_blank" rel="noopener noreferrer">https://google.com</a> now'
    );
  });

  it('should not insert active HTML when pasted plain text has markup glued to a URL', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '';
          if (type === 'text/plain') return 'https://a<img src=x onerror=alert(1)>';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    const call = vi.mocked(document.execCommand).mock.calls.find((c) => c[0] === 'insertHTML');
    expect(call).toBeDefined();
    const inserted = String(call![2]);
    expect(inserted).not.toContain('<img');
    const doc = new DOMParser().parseFromString(`<div>${inserted}</div>`, 'text/html');
    expect(doc.querySelector('img')).toBeNull();
    expect(doc.querySelector('[onerror]')).toBeNull();
    expect(doc.querySelector('a')?.getAttribute('href')).toBe('https://a');
  });

  it('should keep a quote in a pasted URL from breaking out of the href attribute', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '';
          if (type === 'text/plain') return 'https://a"onmouseover="alert(1)';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    const call = vi.mocked(document.execCommand).mock.calls.find((c) => c[0] === 'insertHTML');
    const doc = new DOMParser().parseFromString(`<div>${String(call![2])}</div>`, 'text/html');
    expect(doc.querySelector('[onmouseover]')).toBeNull();
  });

  it('should hide the floating link bubble on mobile', async () => {
    const { useIsMobile } = await import('@/hooks/use-mobile');
    const showBubble = (container: HTMLElement) => {
      const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
      mockSelection.isCollapsed = false;
      (mockRange as Record<string, unknown>).commonAncestorContainer = editor;
      (mockRange as Record<string, unknown>).getBoundingClientRect = () =>
        ({ top: 100, left: 100, width: 50, height: 10 }) as DOMRect;
      fireEvent(document, new Event('selectionchange'));
    };

    // Control: on desktop the same selection shows the bubble.
    const desktop = render(<RichTextEditor content="hello" onChange={mockOnChange} />);
    showBubble(desktop.container);
    expect(await screen.findByTitle('Add Link')).toBeInTheDocument();
    desktop.unmount();

    vi.mocked(useIsMobile).mockReturnValue(true);
    try {
      const mobile = render(<RichTextEditor content="hello" onChange={mockOnChange} />);
      showBubble(mobile.container);
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.queryByTitle('Add Link')).not.toBeInTheDocument();
    } finally {
      vi.mocked(useIsMobile).mockReturnValue(false);
    }
  });

  it('should paste raw plain-text directly if Shift key is active (Ctrl+Shift+V)', () => {
    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;

    // Trigger shift key down
    fireEvent.keyDown(window, { key: 'Shift' });

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(pasteEvent, 'clipboardData', {
      value: {
        getData: (type: string) => {
          if (type === 'text/html') return '<div>ignored html</div>';
          if (type === 'text/plain') return '**plain markdown text**';
          return '';
        },
      },
    });

    fireEvent(editor, pasteEvent);
    expect(document.execCommand).toHaveBeenCalledWith(
      'insertText',
      false,
      '**plain markdown text**'
    );

    // Release shift
    fireEvent.keyUp(window, { key: 'Shift' });
  });

  it('should call onSelectionChange with computed font typography styles', () => {
    const textNode = document.createTextNode('selected text');
    const textParent = document.createElement('span');
    textParent.style.fontSize = '20px';
    textParent.style.lineHeight = '2';
    textParent.appendChild(textNode);

    mockSelection.anchorNode = textNode;
    mockSelection.focusNode = textNode;
    mockSelection.anchorOffset = 0;
    mockSelection.isCollapsed = false;

    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
        onSelectionChange={mockSelectionChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    editor.appendChild(textParent);

    // Trigger selection change triggers
    fireEvent.keyUp(editor);

    expect(mockSelectionChange).toHaveBeenCalledWith({
      blockType: 'Body',
      fontSize: '20px',
      lineHeight: '2',
    });
  });

  it('should trigger formatting keyboard shortcuts', () => {
    const { container } = render(
      <RichTextEditor
        content="hello"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;

    // Ctrl+B
    fireEvent.keyDown(editor, { key: 'b', ctrlKey: true });
    expect(document.execCommand).toHaveBeenCalledWith('bold');

    // Ctrl+I
    fireEvent.keyDown(editor, { key: 'i', ctrlKey: true });
    expect(document.execCommand).toHaveBeenCalledWith('italic');

    // Ctrl+U
    fireEvent.keyDown(editor, { key: 'u', ctrlKey: true });
    expect(document.execCommand).toHaveBeenCalledWith('underline');
  });

  it('should prompt for URL link when Ctrl+K is triggered on desktop viewport', () => {
    vi.mocked(window.prompt).mockReturnValue('https://google.com');

    const { container } = render(
      <RichTextEditor
        content="hello"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    fireEvent.keyDown(editor, { key: 'k', ctrlKey: true });

    expect(window.prompt).toHaveBeenCalledWith('Enter link URL:');
    expect(document.execCommand).toHaveBeenCalledWith('createLink', false, 'https://google.com');
  });

  it('should auto-linkify bare URLs when typed and followed by Space or Enter', () => {
    const textNode = document.createTextNode('visit https://google.com');
    mockSelection.anchorNode = textNode;
    mockSelection.anchorOffset = 24; // length of 'visit https://google.com'
    mockSelection.isCollapsed = true;

    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    editor.appendChild(textNode);

    // Type space
    fireEvent.keyDown(editor, { key: ' ' });

    expect(document.execCommand).toHaveBeenCalledWith('createLink', false, 'https://google.com');
  });

  it('should outdent list items or format headers back to normal text on double Enter key', () => {
    const headerNode = document.createElement('h1');
    headerNode.textContent = ' '; // empty heading
    mockSelection.anchorNode = headerNode;

    const { container } = render(
      <RichTextEditor
        content=""
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]') as HTMLDivElement;
    editor.appendChild(headerNode);

    // Press enter
    fireEvent.keyDown(editor, { key: 'Enter' });

    expect(document.execCommand).toHaveBeenCalledWith('formatBlock', false, 'P');
  });

  it('should open link in a new window on Ctrl+Click', () => {
    render(
      <RichTextEditor
        content="[link](https://google.com)"
        onChange={mockOnChange}
      />
    );

    const link = screen.getByRole('link', { name: 'link' });
    fireEvent.click(link, { ctrlKey: true });

    expect(window.open).toHaveBeenCalledWith('https://google.com', '_blank', 'noopener,noreferrer');
  });

  it('should show hover tooltip on mouse hover over link and hide on mouse leave', async () => {
    render(
      <RichTextEditor
        content="[link](https://google.com)"
        onChange={mockOnChange}
      />
    );

    const link = screen.getByRole('link', { name: 'link' });
    fireEvent.mouseOver(link);

    // Check that custom tooltip is shown
    expect(screen.getByText('Ctrl + Click to open')).toBeInTheDocument();

    fireEvent.mouseOut(link);

    // Check that custom tooltip disappears
    await waitFor(() => {
      expect(screen.queryByText('Ctrl + Click to open')).not.toBeInTheDocument();
    });
  });

  it('should fallback to safe plain text rendering if DOMPurify fails', () => {
    const spySanitize = vi.spyOn(DOMPurify, 'sanitize').mockImplementation(() => {
      throw new Error('Purify failed');
    });

    const { container } = render(
      <RichTextEditor
        content="hello test fallback"
        onChange={mockOnChange}
      />
    );

    const editor = container.querySelector('[contenteditable="true"]');
    expect(editor).toBeInTheDocument();
    expect(editor?.textContent).toBe('hello test fallback');

    spySanitize.mockRestore();
  });
});
