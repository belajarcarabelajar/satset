import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AttachmentUploader from '../AttachmentUploader';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Polyfill File.prototype.arrayBuffer for JSDOM
if (typeof File !== 'undefined' && !File.prototype.arrayBuffer) {
  File.prototype.arrayBuffer = async function () {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        resolve(reader.result as ArrayBuffer);
      };
      reader.readAsArrayBuffer(this);
    });
  };
}

// PNG signature, so the fixtures match what the storage endpoint sniffs.
const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

const mockCompress = vi.fn();
vi.mock('browser-image-compression', () => ({
  default: (...args: unknown[]) => mockCompress(...args),
}));

const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();
const mockRemove = vi.fn();
const mockFrom = vi.fn();
vi.mock('@/api/client', () => ({
  api: {
    storage: {
      from: (bucket: string) => {
        mockFrom(bucket);
        return {
          upload: mockUpload,
          getPublicUrl: mockGetPublicUrl,
          remove: mockRemove,
        };
      },
    },
  },
}));

describe('AttachmentUploader Component Tests', () => {
  beforeEach(() => {
    // mockReset, not clearAllMocks: a test that swaps an implementation must not leak it.
    mockCompress.mockReset();
    mockUpload.mockReset();
    mockGetPublicUrl.mockReset();
    mockRemove.mockReset();
    mockFrom.mockReset();
    mockToast.mockReset();
    mockCompress.mockImplementation((file: File) => Promise.resolve(file));
    // The server signs the key: it answers with "<nonce>.<tag>/<name>" for the bare name it was sent.
    mockUpload.mockImplementation(async (path: string) => ({
      data: { path: `n0nce.t4g/${path}`, url: `/api/storage/forum-attachments/n0nce.t4g/${path}` },
      error: null,
    }));
    mockRemove.mockResolvedValue({ data: [], error: null });
    mockGetPublicUrl.mockReturnValue({ data: { publicUrl: 'https://example.com/attachments/test-file.webp' } });
  });

  const renderComponent = (props = {}) => {
    const defaultProps = {
      userId: 'user-123',
      attachments: [],
      onAttachmentsChange: vi.fn(),
      maxFiles: 3,
      disabled: false,
    };
    return render(<AttachmentUploader {...defaultProps} {...props} />);
  };

  it('renders instructions and limits', () => {
    renderComponent();
    expect(screen.getByText(/Klik atau seret file ke sini/i)).toBeInTheDocument();
    expect(screen.getByText(/0\/3 file · Maks 5MB/i)).toBeInTheDocument();
    expect(screen.queryAllByText(/TXT/i)).toHaveLength(0);
  });

  it('handles uploading an image file successfully', async () => {
    const onAttachmentsChangeMock = vi.fn();
    const { container } = renderComponent({ onAttachmentsChange: onAttachmentsChangeMock });

    const file = new File([pngBytes], 'test.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalled();
      expect(onAttachmentsChangeMock).toHaveBeenCalledWith([
        {
          name: 'test.webp',
          url: 'https://example.com/attachments/test-file.webp',
          type: 'image/webp',
          size: file.size,
        },
      ]);
    });
  });

  it('uploads under a bare file name and builds the url from the path the server returned', async () => {
    mockGetPublicUrl.mockImplementation((path: string) => ({
      data: { publicUrl: `https://satset.example/api/storage/forum-attachments/${path}` },
    }));
    mockUpload.mockResolvedValue({
      data: { path: 'abc123.sig9/1700_photo.webp', url: '/api/storage/forum-attachments/abc123.sig9/1700_photo.webp' },
      error: null,
    });
    const onAttachmentsChangeMock = vi.fn();
    const { container } = renderComponent({ onAttachmentsChange: onAttachmentsChangeMock });

    const file = new File([pngBytes], 'photo.png', { type: 'image/png' });
    fireEvent.change(container.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });

    await waitFor(() => expect(onAttachmentsChangeMock).toHaveBeenCalled());
    const sentPath = mockUpload.mock.calls[0][0] as string;
    expect(sentPath).not.toContain('/');
    expect(sentPath).not.toContain('user-123');
    expect(sentPath).toMatch(/^\d+_photo\.webp$/);
    expect(mockGetPublicUrl).toHaveBeenCalledWith('abc123.sig9/1700_photo.webp');
    const [added] = onAttachmentsChangeMock.mock.calls.at(-1)?.[0] as Array<{ url: string }>;
    expect(added.url).toBe('https://satset.example/api/storage/forum-attachments/abc123.sig9/1700_photo.webp');
  });

  it('rejects a text/plain file before uploading', async () => {
    const onAttachmentsChangeMock = vi.fn();
    const { container } = renderComponent({ onAttachmentsChange: onAttachmentsChangeMock });

    const file = new File(['hello world'], 'notes.txt', { type: 'text/plain' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Tipe file tidak didukung',
          variant: 'destructive',
        })
      );
    });
    expect(mockUpload).not.toHaveBeenCalled();
    expect(onAttachmentsChangeMock).not.toHaveBeenCalled();
    expect(input.accept).not.toMatch(/text\/plain|\.txt/);
  });

  it('handles uploading an image and compresses it', async () => {
    const onAttachmentsChangeMock = vi.fn();
    const { container } = renderComponent({ onAttachmentsChange: onAttachmentsChangeMock });

    const file = new File(['image content'], 'test.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalled();
      expect(onAttachmentsChangeMock).toHaveBeenCalled();
    });
  });

  it('displays error toast for invalid file type', async () => {
    const { container } = renderComponent();

    const file = new File(['pdf content'], 'test.pdf', { type: 'application/pdf' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Tipe file tidak didukung',
          variant: 'destructive',
        })
      );
    });
  });

  it('displays error toast for file too large', async () => {
    const { container } = renderComponent();

    const hugeSize = 10 * 1024 * 1024; // 10MB
    const file = new File([pngBytes], 'huge.png', { type: 'image/png' });
    Object.defineProperty(file, 'size', { value: hugeSize });

    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'File terlalu besar',
          variant: 'destructive',
        })
      );
    });
  });

  it('displays error toast if max files limit is exceeded', async () => {
    const currentAttachments = [
      { name: '1.png', url: 'u1', type: 'image/png', size: 10 },
      { name: '2.png', url: 'u2', type: 'image/png', size: 10 },
      { name: '3.png', url: 'u3', type: 'image/png', size: 10 },
    ];
    const { container } = renderComponent({ attachments: currentAttachments });

    const file = new File([pngBytes], '4.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(input).toBeInTheDocument();

    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Terlalu banyak file',
          variant: 'destructive',
        })
      );
    });
  });

  it('renders preview thumbnails with remove button', () => {
    const currentAttachments = [
      { name: '1.png', url: 'https://example.com/1.png', type: 'image/png', size: 2048 },
      { name: '2.txt', url: 'https://example.com/2.txt', type: 'text/plain', size: 1024 },
    ];
    const onAttachmentsChangeMock = vi.fn();
    renderComponent({ attachments: currentAttachments, onAttachmentsChange: onAttachmentsChangeMock });

    // Check sizes
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    expect(screen.getByText('1.0 KB')).toBeInTheDocument();

    // Check images image preview src
    const img = screen.getByAltText('1.png');
    expect(img).toHaveAttribute('src', 'https://example.com/1.png');

    // Check text files preview icon fallback
    expect(screen.getByText('2.txt')).toBeInTheDocument();

    // Click remove button for first item
    const buttons = screen.getAllByRole('button');
    const removeBtn = buttons[buttons.length - 1]; // Select remove button (the close X button inside thumbnails)
    fireEvent.click(removeBtn);

    expect(onAttachmentsChangeMock).toHaveBeenCalled();
  });

  it('skips an image whose compression fails instead of uploading the original', async () => {
    mockCompress.mockRejectedValue(new Error('canvas unavailable'));
    const onAttachmentsChangeMock = vi.fn();
    const { container } = renderComponent({ onAttachmentsChange: onAttachmentsChangeMock });

    const file = new File([pngBytes], 'gps.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
    });
    expect(mockUpload).not.toHaveBeenCalled();
    expect(onAttachmentsChangeMock).not.toHaveBeenCalled();
  });

  it('does not bring back an attachment removed while an upload was pending', async () => {
    let resolveUpload: (value: { data: { path: string }; error: null }) => void = () => {};
    mockUpload.mockImplementation(
      () => new Promise((resolve) => { resolveUpload = resolve; }),
    );
    const kept = { name: 'kept.webp', url: '/api/storage/forum-attachments/user-123/1_kept.webp', type: 'image/webp', size: 10 };
    const removed = { name: 'gone.webp', url: '/api/storage/forum-attachments/user-123/2_gone.webp', type: 'image/webp', size: 10 };
    const onAttachmentsChangeMock = vi.fn();
    const props = {
      userId: 'user-123',
      onAttachmentsChange: onAttachmentsChangeMock,
      maxFiles: 3,
      disabled: false,
    };
    const { container, rerender } = render(<AttachmentUploader {...props} attachments={[kept, removed]} />);

    const file = new File([pngBytes], 'new.png', { type: 'image/png' });
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    await waitFor(() => expect(mockUpload).toHaveBeenCalled());

    // The parent dropped `removed` while the upload was still in flight.
    rerender(<AttachmentUploader {...props} attachments={[kept]} />);
    resolveUpload({ data: { path: 'n0nce.t4g/1_new.webp' }, error: null });

    await waitFor(() => expect(onAttachmentsChangeMock).toHaveBeenCalled());
    const latest = onAttachmentsChangeMock.mock.calls.at(-1)?.[0] as Array<{ name: string }>;
    expect(latest.map((a) => a.name)).toEqual(['kept.webp', 'new.webp']);
  });

  it('deletes the removed attachment from storage', async () => {
    const attachment = {
      name: 'a.webp',
      url: 'https://satset.example/api/storage/forum-attachments/user-123/1700_a.webp?v=2',
      type: 'image/webp',
      size: 10,
    };
    const onAttachmentsChangeMock = vi.fn();
    renderComponent({ attachments: [attachment], onAttachmentsChange: onAttachmentsChangeMock });

    fireEvent.click(screen.getAllByRole('button').at(-1) as HTMLElement);

    expect(onAttachmentsChangeMock).toHaveBeenCalledWith([]);
    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith(['user-123/1700_a.webp']));
    expect(mockFrom).toHaveBeenCalledWith('forum-attachments');
  });

  it('deletes a removed attachment stored under a server-signed key', async () => {
    // The key carries no user id; the server refuses a delete of a key the caller did not upload.
    const attachment = {
      name: 'b.webp',
      url: '/api/storage/forum-attachments/abc.def/1700_b.webp?v=2',
      type: 'image/webp',
      size: 10,
    };
    const onAttachmentsChangeMock = vi.fn();
    renderComponent({ attachments: [attachment], onAttachmentsChange: onAttachmentsChangeMock });

    fireEvent.click(screen.getAllByRole('button').at(-1) as HTMLElement);

    expect(onAttachmentsChangeMock).toHaveBeenCalledWith([]);
    await waitFor(() => expect(mockRemove).toHaveBeenCalledWith(['abc.def/1700_b.webp']));
  });

  it('does not delete a url outside the attachments bucket', async () => {
    const attachment = {
      name: 'c.webp',
      url: 'https://cdn.example.com/elsewhere/c.webp',
      type: 'image/webp',
      size: 10,
    };
    const onAttachmentsChangeMock = vi.fn();
    renderComponent({ attachments: [attachment], onAttachmentsChange: onAttachmentsChangeMock });

    fireEvent.click(screen.getAllByRole('button').at(-1) as HTMLElement);

    expect(onAttachmentsChangeMock).toHaveBeenCalledWith([]);
    expect(mockRemove).not.toHaveBeenCalled();
  });
});
