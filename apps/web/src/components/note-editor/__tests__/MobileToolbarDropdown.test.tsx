import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import MobileToolbarDropdown from '../MobileToolbarDropdown';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const DropdownMenuContext = React.createContext<{
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}>({});

interface DropdownProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  asChild?: boolean;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  className?: string;
}

vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children, open, onOpenChange }: DropdownProps) => (
    <DropdownMenuContext.Provider value={{ open, onOpenChange }}>
      <div data-testid="dropdown-menu">{children}</div>
    </DropdownMenuContext.Provider>
  ),
  DropdownMenuTrigger: ({ children, asChild }: DropdownProps) => {
    const { open, onOpenChange } = React.useContext(DropdownMenuContext);
    const handleClick = () => {
      if (onOpenChange) onOpenChange(!open);
    };
    if (asChild && React.isValidElement(children)) {
      return React.cloneElement(children as React.ReactElement<{ onClick?: (e: React.MouseEvent) => void }>, {
        onClick: (e: React.MouseEvent) => {
          const childProps = children.props as { onClick?: (e: React.MouseEvent) => void };
          if (childProps.onClick) childProps.onClick(e);
          handleClick();
        },
      });
    }
    return (
      <div onClick={handleClick} data-testid="dropdown-trigger">
        {children}
      </div>
    );
  },
  DropdownMenuContent: ({ children }: DropdownProps) => {
    const { open } = React.useContext(DropdownMenuContext);
    if (!open) return null;
    return <div data-testid="dropdown-content">{children}</div>;
  },
  DropdownMenuItem: ({ children, onClick, disabled, className }: DropdownProps) => {
    const { onOpenChange } = React.useContext(DropdownMenuContext);
    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (onClick) onClick(e);
      if (onOpenChange) onOpenChange(false);
    };
    return (
      <button onClick={handleClick} disabled={disabled} className={className}>
        {children}
      </button>
    );
  },
  DropdownMenuSeparator: () => <hr data-testid="dropdown-separator" />,
}));

vi.mock('@/lib/fileImport', () => ({
  processFile: vi.fn(),
}));

vi.mock('@/utils/imageOCR', () => ({
  validateImageFile: vi.fn(),
  extractTextFromImage: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

import { processFile } from '@/lib/fileImport';
import { validateImageFile, extractTextFromImage } from '@/utils/imageOCR';
import { toast } from 'sonner';

describe('MobileToolbarDropdown Component Tests', () => {
  const mockNote = {
    id: 'note-1',
    title: 'Mobile Dropdown Note',
    content: 'Some content',
    timestamp: Date.now(),
    pinned: false,
  };

  const defaultProps = {
    note: mockNote,
    isGeneratingSummary: false,
    handleSummaryGeneration: vi.fn(),
    isGeneratingWriting: false,
    handleWritingAssistantGeneration: vi.fn(),
    onExportNote: vi.fn(),
    onDeleteNote: vi.fn(),
    isDarkMode: false,
    toggleDarkMode: vi.fn(),
    onCreateNote: vi.fn(),
    onImportFile: vi.fn(),
    onImageText: vi.fn(),
    isTeam: false,
    onShareNote: vi.fn(),
    hasTextSelection: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const openDropdown = () => {
    const trigger = screen.getByRole('button', { name: /More options/i });
    fireEvent.click(trigger);
  };

  it('renders overflow trigger and opens dropdown with correct basic actions', () => {
    render(<MobileToolbarDropdown {...defaultProps} />);

    expect(screen.getByRole('button', { name: /More options/i })).toBeInTheDocument();
    openDropdown();

    expect(screen.getByText('New Note')).toBeInTheDocument();
    expect(screen.queryByText('Share Notebook')).not.toBeInTheDocument(); // isTeam is false
    expect(screen.getByText('AI Summarizer')).toBeInTheDocument();
    expect(screen.getByText('AI Writing Assistant')).toBeInTheDocument();
    expect(screen.getByText('Import File')).toBeInTheDocument();
    expect(screen.getByText('Upload Gambar (OCR)')).toBeInTheDocument();
    expect(screen.getByText('Export Note')).toBeInTheDocument();
    expect(screen.getByText('Dark Mode')).toBeInTheDocument();
    expect(screen.getByText('Delete Note')).toBeInTheDocument();
  });

  it('renders Share Notebook when isTeam is true and calls onShareNote', () => {
    const onShareNoteMock = vi.fn();
    render(<MobileToolbarDropdown {...defaultProps} isTeam={true} onShareNote={onShareNoteMock} />);
    openDropdown();

    const shareBtn = screen.getByText('Share Notebook');
    expect(shareBtn).toBeInTheDocument();
    fireEvent.click(shareBtn);
    expect(onShareNoteMock).toHaveBeenCalledTimes(1);
  });

  it('triggers onCreateNote callback when New Note is clicked', () => {
    const onCreateNoteMock = vi.fn();
    render(<MobileToolbarDropdown {...defaultProps} onCreateNote={onCreateNoteMock} />);
    openDropdown();

    fireEvent.click(screen.getByText('New Note'));
    expect(onCreateNoteMock).toHaveBeenCalledTimes(1);
  });

  it('triggers handleSummaryGeneration and handles isGeneratingSummary loading state', () => {
    const handleSummaryGenerationMock = vi.fn();
    const { rerender } = render(
      <MobileToolbarDropdown
        {...defaultProps}
        handleSummaryGeneration={handleSummaryGenerationMock}
      />
    );
    openDropdown();

    fireEvent.click(screen.getByText('AI Summarizer'));
    expect(handleSummaryGenerationMock).toHaveBeenCalledTimes(1);

    // Rerender in loading state
    rerender(
      <MobileToolbarDropdown
        {...defaultProps}
        isGeneratingSummary={true}
        handleSummaryGeneration={handleSummaryGenerationMock}
      />
    );
    openDropdown();
    expect(screen.getByText('Summarizing...')).toBeInTheDocument();
  });

  it('displays correct label for AI Writing Assistant when hasTextSelection is false', () => {
    const handleWritingMock = vi.fn();
    render(
      <MobileToolbarDropdown
        {...defaultProps}
        handleWritingAssistantGeneration={handleWritingMock}
        hasTextSelection={false}
      />
    );
    openDropdown();
    expect(screen.getByText('AI Writing Assistant')).toBeInTheDocument();
  });

  it('displays correct label for AI Writing Assistant when hasTextSelection is true', () => {
    const handleWritingMock = vi.fn();
    render(
      <MobileToolbarDropdown
        {...defaultProps}
        handleWritingAssistantGeneration={handleWritingMock}
        hasTextSelection={true}
      />
    );
    openDropdown();
    expect(screen.getByText('✨ Improve Selection')).toBeInTheDocument();
  });

  it('displays correct label for AI Writing Assistant when isGeneratingWriting is true', () => {
    const handleWritingMock = vi.fn();
    render(
      <MobileToolbarDropdown
        {...defaultProps}
        handleWritingAssistantGeneration={handleWritingMock}
        isGeneratingWriting={true}
      />
    );
    openDropdown();
    expect(screen.getByText('Improving...')).toBeInTheDocument();
  });

  it('triggers onExportNote when Export Note is clicked', () => {
    const onExportNoteMock = vi.fn();
    render(<MobileToolbarDropdown {...defaultProps} onExportNote={onExportNoteMock} />);
    openDropdown();

    fireEvent.click(screen.getByText('Export Note'));
    expect(onExportNoteMock).toHaveBeenCalledWith(mockNote);
  });

  it('triggers toggleDarkMode and toggles text depending on state', () => {
    const toggleDarkModeMock = vi.fn();
    const { rerender } = render(
      <MobileToolbarDropdown {...defaultProps} toggleDarkMode={toggleDarkModeMock} isDarkMode={false} />
    );
    openDropdown();
    fireEvent.click(screen.getByText('Dark Mode'));
    expect(toggleDarkModeMock).toHaveBeenCalledTimes(1);

    // Rerender as dark mode
    rerender(
      <MobileToolbarDropdown {...defaultProps} toggleDarkMode={toggleDarkModeMock} isDarkMode={true} />
    );
    openDropdown();
    expect(screen.getByText('Light Mode')).toBeInTheDocument();
  });

  it('triggers onDeleteNote when Delete Note is clicked', () => {
    const onDeleteNoteMock = vi.fn();
    render(<MobileToolbarDropdown {...defaultProps} onDeleteNote={onDeleteNoteMock} />);
    openDropdown();

    fireEvent.click(screen.getByText('Delete Note'));
    expect(onDeleteNoteMock).toHaveBeenCalledTimes(1);
  });

  it('imperatively mocks file input click for file import', async () => {
    const onImportFileMock = vi.fn();
    vi.mocked(processFile).mockResolvedValue({ content: 'Imported md data', filename: 'test.md' });

    render(<MobileToolbarDropdown {...defaultProps} onImportFile={onImportFileMock} />);
    openDropdown();

    // Mock createElement to capture the input element created
    const inputMock = {
      click: vi.fn(),
      addEventListener: vi.fn(),
      type: '',
      accept: '',
      onchange: null as unknown as (e: unknown) => void,
    } as unknown as HTMLInputElement & { onchange: (e: unknown) => void };
    const originalCreateElement = document.createElement;
    vi.spyOn(document, 'createElement').mockImplementation((tagName) => {
      if (tagName === 'input') {
        return inputMock;
      }
      return originalCreateElement.call(document, tagName);
    });

    fireEvent.click(screen.getByText('Import File'));

    expect(document.createElement).toHaveBeenCalledWith('input');
    expect(inputMock.type).toBe('file');
    expect(inputMock.click).toHaveBeenCalledTimes(1);

    // Simulate file selected event
    const mockFile = new File(['Imported md data'], 'test.md', { type: 'text/markdown' });
    const event = {
      target: {
        files: [mockFile],
      },
    };
    await inputMock.onchange(event);

    expect(processFile).toHaveBeenCalledWith(mockFile);
    expect(onImportFileMock).toHaveBeenCalledWith('Imported md data', 'test.md');
    expect(toast.success).toHaveBeenCalledWith('"test.md" imported successfully.');

    // Restore createElement spy
    vi.restoreAllMocks();
  });

  it('imperatively mocks file input click for image OCR upload', async () => {
    const onImageTextMock = vi.fn();
    vi.mocked(validateImageFile).mockReturnValue(null); // Valid image
    vi.mocked(extractTextFromImage).mockResolvedValue('OCR extracted textual data');

    render(<MobileToolbarDropdown {...defaultProps} onImageText={onImageTextMock} />);
    openDropdown();

    const inputMock = {
      click: vi.fn(),
      addEventListener: vi.fn(),
      type: '',
      accept: '',
      onchange: null as unknown as (e: unknown) => void,
    } as unknown as HTMLInputElement & { onchange: (e: unknown) => void };
    const originalCreateElement = document.createElement;
    vi.spyOn(document, 'createElement').mockImplementation((tagName) => {
      if (tagName === 'input') {
        return inputMock;
      }
      return originalCreateElement.call(document, tagName);
    });

    fireEvent.click(screen.getByText('Upload Gambar (OCR)'));

    expect(document.createElement).toHaveBeenCalledWith('input');
    expect(inputMock.type).toBe('file');
    expect(inputMock.click).toHaveBeenCalledTimes(1);

    // Simulate file selection
    const mockImage = new File(['image-data'], 'test.png', { type: 'image/png' });
    const event = {
      target: {
        files: [mockImage],
      },
    };
    await inputMock.onchange(event);

    expect(validateImageFile).toHaveBeenCalledWith(mockImage);
    expect(extractTextFromImage).toHaveBeenCalledWith(mockImage);
    expect(onImageTextMock).toHaveBeenCalledWith('OCR extracted textual data');
    expect(toast.success).toHaveBeenCalledWith('Teks berhasil diekstrak (26 karakter)');

    // Restore createElement spy
    vi.restoreAllMocks();
  });
});
