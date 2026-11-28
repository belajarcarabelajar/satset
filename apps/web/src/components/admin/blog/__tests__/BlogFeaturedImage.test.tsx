import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BlogFeaturedImage } from '../BlogFeaturedImage';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

vi.mock('browser-image-compression', () => ({
  default: vi.fn().mockImplementation((file) => Promise.resolve(file)),
}));

const mockUpload = vi.fn();
const mockGetPublicUrl = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: () => ({
        upload: mockUpload,
        getPublicUrl: mockGetPublicUrl,
      }),
    },
  },
}));

describe('BlogFeaturedImage Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpload.mockResolvedValue({ error: null });
    mockGetPublicUrl.mockReturnValue({ data: { publicUrl: 'https://example.com/blog-images/covers/cover-123.png' } });
  });

  it('renders upload layout when no value is provided', () => {
    render(<BlogFeaturedImage value="" onChange={vi.fn()} />);

    expect(screen.getByText('Click to upload')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Atau paste URL gambar...')).toBeInTheDocument();
  });

  it('renders preview layout when a value is provided', () => {
    render(<BlogFeaturedImage value="https://example.com/my-cover.png" onChange={vi.fn()} />);

    const img = screen.getByAltText('Featured image preview');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', 'https://example.com/my-cover.png');
    expect(screen.getByRole('button', { name: /Remove image/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Replace image/i })).toBeInTheDocument();
  });

  it('handles uploading an image file successfully', async () => {
    const onChangeMock = vi.fn();
    render(<BlogFeaturedImage value="" onChange={onChangeMock} />);

    const file = new File(['image data'], 'cover.png', { type: 'image/png' });
    const fileInput = screen.getByText('Click to upload').closest('label')?.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalled();
      expect(onChangeMock).toHaveBeenCalledWith('https://example.com/blog-images/covers/cover-123.png');
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Image uploaded successfully' }));
    });
  });

  it('handles uploading a non-image file and triggers error toast', async () => {
    render(<BlogFeaturedImage value="" onChange={vi.fn()} />);

    const file = new File(['text data'], 'doc.txt', { type: 'text/plain' });
    const fileInput = screen.getByText('Click to upload').closest('label')?.querySelector('input[type="file"]') as HTMLInputElement;

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpload).not.toHaveBeenCalled();
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Invalid file type',
          variant: 'destructive',
        })
      );
    });
  });

  it('handles replacing an existing image successfully', async () => {
    const onChangeMock = vi.fn();
    render(<BlogFeaturedImage value="https://example.com/old-cover.png" onChange={onChangeMock} />);

    const file = new File(['image data'], 'new-cover.png', { type: 'image/png' });
    const replaceInput = screen.getByLabelText('Replace featured image') as HTMLInputElement;
    expect(replaceInput).toBeInTheDocument();

    fireEvent.change(replaceInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUpload).toHaveBeenCalled();
      expect(onChangeMock).toHaveBeenCalledWith('https://example.com/blog-images/covers/cover-123.png');
    });
  });

  it('calls onChange with blank string when removing image', () => {
    const onChangeMock = vi.fn();
    render(<BlogFeaturedImage value="https://example.com/my-cover.png" onChange={onChangeMock} />);

    fireEvent.click(screen.getByRole('button', { name: /Remove image/i }));

    expect(onChangeMock).toHaveBeenCalledWith('');
  });

  it('applies manually pasted URL via the apply button', () => {
    const onChangeMock = vi.fn();
    render(<BlogFeaturedImage value="" onChange={onChangeMock} />);

    const input = screen.getByPlaceholderText('Atau paste URL gambar...');
    fireEvent.change(input, { target: { value: 'https://example.com/manual.jpg' } });

    const applyBtn = screen.getByRole('button', { name: 'Apply URL' });
    fireEvent.click(applyBtn);

    expect(onChangeMock).toHaveBeenCalledWith('https://example.com/manual.jpg');
    expect(input).toHaveValue('');
  });

  it('applies manually pasted URL via Enter key press', () => {
    const onChangeMock = vi.fn();
    render(<BlogFeaturedImage value="" onChange={onChangeMock} />);

    const input = screen.getByPlaceholderText('Atau paste URL gambar...');
    fireEvent.change(input, { target: { value: 'https://example.com/manual.jpg' } });

    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    expect(onChangeMock).toHaveBeenCalledWith('https://example.com/manual.jpg');
  });
});
