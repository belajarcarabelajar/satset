import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BlogTrash from '../admin/blog/BlogTrash';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Mock useToast
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

// Mock blogService
vi.mock('@/services/BlogService', () => ({
  blogService: {
    listAll: vi.fn(),
    restore: vi.fn(),
    deletePermanent: vi.fn(),
  },
}));

import { blogService, BlogPost } from '@/services/BlogService';

const mockTrashedPosts = [
  {
    id: 'post-trashed-1',
    title: 'An Old Trashed Article',
    deleted_at: '2026-05-22T08:00:00Z',
  },
];

describe('BlogTrash Functional & Dialog Deletion Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(blogService.listAll).mockResolvedValue({
      data: mockTrashedPosts as unknown as BlogPost[],
      count: 1,
    });
  });

  const renderBlogTrash = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <BlogTrash />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render deleted posts list correctly', async () => {
    renderBlogTrash();

    expect(screen.getByText('Trash')).toBeInTheDocument();
    expect(screen.getByText('Deleted Posts')).toBeInTheDocument();

    await waitFor(() => {
      expect(blogService.listAll).toHaveBeenCalledWith({
        includeDeleted: true,
        pageSize: 50,
      });
      expect(screen.getByText('An Old Trashed Article')).toBeInTheDocument();
    });
  });

  it('should call blogService.restore and trigger toast notification on restore click', async () => {
    renderBlogTrash();

    await waitFor(() => {
      expect(screen.getByText('An Old Trashed Article')).toBeInTheDocument();
    });

    vi.mocked(blogService.restore).mockResolvedValue();

    const restoreBtn = screen.getByRole('button', { name: /Restore/i });
    fireEvent.click(restoreBtn);

    await waitFor(() => {
      expect(blogService.restore).toHaveBeenCalledWith('post-trashed-1');
      expect(mockToast).toHaveBeenCalledWith({ title: 'Post restored successfully' });
    });
  });

  it('should open confirmation dialog and trigger permanent deletion on confirm click', async () => {
    renderBlogTrash();

    await waitFor(() => {
      expect(screen.getByText('An Old Trashed Article')).toBeInTheDocument();
    });

    vi.mocked(blogService.deletePermanent).mockResolvedValue();

    const deleteBtn = screen.getByRole('button', { name: /Delete/i });
    fireEvent.click(deleteBtn);

    // Assert AlertDialog elements are visible
    expect(screen.getByText('Hapus Permanen?')).toBeInTheDocument();
    expect(screen.getByText(/Tindakan ini tidak dapat dibatalkan/i)).toBeInTheDocument();

    const confirmActionBtn = screen.getByRole('button', { name: /Hapus Selamanya/i });
    fireEvent.click(confirmActionBtn);

    await waitFor(() => {
      expect(blogService.deletePermanent).toHaveBeenCalledWith('post-trashed-1');
      expect(mockToast).toHaveBeenCalledWith({ title: 'Post deleted permanently' });
    });
  });
});
