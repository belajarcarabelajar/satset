import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BlogAdminDashboard from '../admin/blog/BlogAdminDashboard';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Mock useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock useToast
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

// Mock blogService
vi.mock('@/services/BlogService', () => ({
  blogService: {
    listAll: vi.fn(),
    softDelete: vi.fn(),
  },
}));

import { blogService, BlogPost } from '@/services/BlogService';

// Mock child components
vi.mock('@/components/admin/blog/BlogCategoriesTab', () => ({
  BlogCategoriesTab: () => <div data-testid="categories-tab">Mocked Categories Tab</div>,
}));

vi.mock('@/components/admin/blog/ColumnSettingsModal', () => ({
  ColumnSettingsModal: ({ open, onOpenChange }: { open: boolean; onOpenChange: (val: boolean) => void }) => (
    open ? (
      <div data-testid="column-modal">
        Mocked Column Settings Modal
        <button onClick={() => onOpenChange(false)}>Close Modal</button>
      </div>
    ) : null
  ),
}));

const mockPosts = [
  {
    id: 'post-1',
    title: 'Testing TDD Foundations in React',
    slug: 'testing-tdd-foundations-in-react',
    status: 'published',
    word_count: 420,
    updated_at: '2026-05-22T10:00:00Z',
    blog_categories: { name: 'Engineering' },
  },
  {
    id: 'post-2',
    title: 'Draft Article on Clean Code',
    slug: 'draft-article-clean-code',
    status: 'draft',
    word_count: 150,
    updated_at: '2026-05-21T11:00:00Z',
    blog_categories: { name: 'Methodology' },
  },
];

describe('BlogAdminDashboard Functional & Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Default listAll mock implementation
    vi.mocked(blogService.listAll).mockResolvedValue({
      data: mockPosts as unknown as BlogPost[],
      count: 2,
    });
  });

  const renderDashboard = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <BlogAdminDashboard />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should fetch posts and render list correctly', async () => {
    renderDashboard();

    expect(screen.getByText('Blog Admin')).toBeInTheDocument();
    
    // Check loading indicator
    expect(screen.getByRole('main')).toBeInTheDocument();

    await waitFor(() => {
      expect(blogService.listAll).toHaveBeenCalledWith({
        status: undefined,
        page: 1,
        pageSize: 20,
        search: undefined,
        sortBy: 'updated_at_desc',
      });
      // Check rendered posts
      expect(screen.getByText('Testing TDD Foundations in React')).toBeInTheDocument();
      expect(screen.getByText('Draft Article on Clean Code')).toBeInTheDocument();
    });
  });

  it('should switch to Categories tab when clicked', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Testing TDD Foundations in React')).toBeInTheDocument();
    });

    const categoriesBtn = screen.getByRole('button', { name: /Categories/i });
    fireEvent.click(categoriesBtn);

    expect(screen.getByTestId('categories-tab')).toBeInTheDocument();
    expect(screen.queryByText('Daftar Post')).not.toBeInTheDocument();
  });

  it('should navigate to edit/new paths', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Testing TDD Foundations in React')).toBeInTheDocument();
    });

    const newPostBtn = screen.getByRole('button', { name: /New Post/i });
    fireEvent.click(newPostBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/app/admin/blog/new');
  });

  it('should call soft delete and show toast notification when Trash icon is clicked', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Testing TDD Foundations in React')).toBeInTheDocument();
    });

    vi.mocked(blogService.softDelete).mockResolvedValue();

    // Click trash button on the first post row
    const deleteBtns = screen.getAllByTitle('Hapus ke Trash');
    
    // Click the delete element
    fireEvent.click(deleteBtns[0]!);

    await waitFor(() => {
      expect(blogService.softDelete).toHaveBeenCalledWith('post-1');
      expect(mockToast).toHaveBeenCalledWith({ title: 'Post moved to trash' });
    });
  });

  it('should toggle column setting modal display', async () => {
    renderDashboard();

    await waitFor(() => {
      expect(screen.getByText('Testing TDD Foundations in React')).toBeInTheDocument();
    });

    const colBtn = screen.getByRole('button', { name: /Kolom/i });
    fireEvent.click(colBtn);

    expect(screen.getByTestId('column-modal')).toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /Close Modal/i });
    fireEvent.click(closeBtn);

    expect(screen.queryByTestId('column-modal')).not.toBeInTheDocument();
  });
});
