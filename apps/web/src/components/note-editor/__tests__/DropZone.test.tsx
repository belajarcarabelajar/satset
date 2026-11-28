import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import DropZone from '../DropZone';
import { processFile } from '@/lib/fileImport';
import { isImageFile, validateImageFile, extractTextFromImage } from '@/utils/imageOCR';
import { toast } from 'sonner';

expect.extend(matchers);

vi.mock('@/lib/fileImport', () => ({
  processFile: vi.fn(),
}));

vi.mock('@/utils/imageOCR', () => ({
  isImageFile: vi.fn(),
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

describe('DropZone Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render children elements properly', () => {
    render(
      <DropZone onFileImport={vi.fn()} isDarkMode={false}>
        <div data-testid="child-element">Editor Content</div>
      </DropZone>
    );

    expect(screen.getByTestId('child-element')).toBeInTheDocument();
    expect(screen.getByTestId('child-element')).toHaveTextContent('Editor Content');
  });

  it('should show the drag overlay when dragging files over the dropzone', () => {
    render(
      <DropZone onFileImport={vi.fn()} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    // Initial state: overlay not visible
    expect(screen.queryByText(/lepaskan file di sini/i)).not.toBeInTheDocument();

    const container = screen.getByText('Editor Content').parentElement!;

    // Simulate drag enter
    fireEvent.dragEnter(container, {
      dataTransfer: {
        items: [{ kind: 'file', type: 'text/plain' }],
      },
    });

    expect(screen.getByText(/lepaskan file di sini/i)).toBeInTheDocument();

    // Simulate drag leave
    fireEvent.dragLeave(container);
    expect(screen.queryByText(/lepaskan file di sini/i)).not.toBeInTheDocument();
  });

  it('should process dropped non-image file successfully', async () => {
    const onFileImport = vi.fn();
    vi.mocked(isImageFile).mockReturnValue(false);
    vi.mocked(processFile).mockResolvedValue({
      content: 'Imported file content text',
      filename: 'document.txt',
    });

    render(
      <DropZone onFileImport={onFileImport} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    const container = screen.getByText('Editor Content').parentElement!;

    const file = new File(['file content'], 'document.txt', { type: 'text/plain' });

    // Drag enter first to set visual counter
    fireEvent.dragEnter(container, {
      dataTransfer: {
        items: [{ kind: 'file', type: 'text/plain' }],
      },
    });

    // Simulate drop
    await fireEvent.drop(container, {
      dataTransfer: {
        files: [file],
      },
    });

    await waitFor(() => {
      expect(processFile).toHaveBeenCalledWith(file);
      expect(onFileImport).toHaveBeenCalledWith('Imported file content text', 'document.txt');
      expect(toast.success).toHaveBeenCalledWith('"document.txt" imported successfully.');
    });
  });

  it('should handle failed processFile import by raising error toast', async () => {
    const onFileImport = vi.fn();
    vi.mocked(isImageFile).mockReturnValue(false);
    vi.mocked(processFile).mockRejectedValue(new Error('Failed to read file.'));

    render(
      <DropZone onFileImport={onFileImport} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    const container = screen.getByText('Editor Content').parentElement!;
    const file = new File(['bad content'], 'error.txt', { type: 'text/plain' });

    await fireEvent.drop(container, {
      dataTransfer: {
        files: [file],
      },
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to read file.');
      expect(onFileImport).not.toHaveBeenCalled();
    });
  });

  it('should process dropped image file successfully via extractTextFromImage OCR', async () => {
    const onFileImport = vi.fn();
    const onImageText = vi.fn();
    vi.mocked(isImageFile).mockReturnValue(true);
    vi.mocked(validateImageFile).mockReturnValue(null);
    vi.mocked(extractTextFromImage).mockResolvedValue('Extracted Text from Image OCR!');

    render(
      <DropZone onFileImport={onFileImport} onImageText={onImageText} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    const container = screen.getByText('Editor Content').parentElement!;
    const file = new File(['image byte content'], 'photo.png', { type: 'image/png' });

    await fireEvent.drop(container, {
      dataTransfer: {
        files: [file],
      },
    });

    await waitFor(() => {
      expect(validateImageFile).toHaveBeenCalledWith(file);
      expect(extractTextFromImage).toHaveBeenCalledWith(file);
      expect(onImageText).toHaveBeenCalledWith('Extracted Text from Image OCR!');
      expect(toast.success).toHaveBeenCalledWith('Teks berhasil diekstrak (30 karakter)');
    });
  });

  it('should use onFileImport fallback for image drops when onImageText is not defined', async () => {
    const onFileImport = vi.fn();
    vi.mocked(isImageFile).mockReturnValue(true);
    vi.mocked(validateImageFile).mockReturnValue(null);
    vi.mocked(extractTextFromImage).mockResolvedValue('Fallback Extracted OCR text');

    render(
      <DropZone onFileImport={onFileImport} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    const container = screen.getByText('Editor Content').parentElement!;
    const file = new File(['image byte content'], 'photo.png', { type: 'image/png' });

    await fireEvent.drop(container, {
      dataTransfer: {
        files: [file],
      },
    });

    await waitFor(() => {
      expect(onFileImport).toHaveBeenCalledWith('Fallback Extracted OCR text', 'image-ocr.txt');
    });
  });

  it('should raise toast when validation error occurs for image drops', async () => {
    vi.mocked(isImageFile).mockReturnValue(true);
    vi.mocked(validateImageFile).mockReturnValue('Image file size exceeds limit.');

    render(
      <DropZone onFileImport={vi.fn()} isDarkMode={false}>
        <div>Editor Content</div>
      </DropZone>
    );

    const container = screen.getByText('Editor Content').parentElement!;
    const file = new File(['large image byte content'], 'photo.png', { type: 'image/png' });

    await fireEvent.drop(container, {
      dataTransfer: {
        files: [file],
      },
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Image file size exceeds limit.');
      expect(extractTextFromImage).not.toHaveBeenCalled();
    });
  });
});
