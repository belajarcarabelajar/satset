// The schedule test expects UTC+7 wall clock time.
process.env.TZ = 'Asia/Jakarta';

import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BlogEditor from '../admin/blog/BlogEditor';
import { MemoryRouter, Route, Routes } from 'react-router';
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

// Mock useSupabaseAuth
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({ user: { id: 'admin-user-uuid', email: 'creator@satset.com' } }),
}));

// Mock blogService
vi.mock('@/services/BlogService', () => ({
  blogService: {
    getCategories: vi.fn(),
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
}));

import { blogService, BlogPost } from '@/services/BlogService';

// Mock child components to keep tests deterministic and stable under JSDOM
vi.mock('@/components/admin/blog/BlogWysiwygEditor', () => ({
  BlogWysiwygEditor: ({ content, onChange, onWordCountChange }: { content: string; onChange: (v: string) => void; onWordCountChange?: (count: number) => void }) => (
    <textarea
      data-testid="wysiwyg-editor"
      value={content}
      onChange={(e) => {
        onChange(e.target.value);
        onWordCountChange?.(e.target.value.split(/\s+/).filter(Boolean).length);
      }}
    />
  ),
}));

vi.mock('@/components/admin/blog/BlogFeaturedImage', () => ({
  BlogFeaturedImage: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
    <input
      data-testid="featured-image-input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const mockCategories = [
  { id: 'cat-1', name: 'Engineering', slug: 'engineering' },
  { id: 'cat-2', name: 'Productivity', slug: 'productivity' },
];

const mockBlogPost = {
  id: 'post-123',
  title: 'Existing Post Title',
  slug: 'existing-post-title',
  content: 'Existing post content goes here.',
  excerpt: 'Existing post excerpt.',
  category_id: 'cat-1',
  meta_title: 'Meta Title',
  meta_description: 'Meta Description',
  status: 'draft',
  published_at: '',
  featured_image: '',
};

describe('BlogEditor Page TDD Form Controls and Autosave Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.spyOn(window, 'confirm').mockImplementation(() => false);
    vi.mocked(blogService.getCategories).mockResolvedValue(mockCategories);
    vi.mocked(blogService.getById).mockResolvedValue(mockBlogPost as unknown as BlogPost);
  });

  const renderNewPostEditor = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/admin/blog/new']}>
          <Routes>
            <Route path="/app/admin/blog/new" element={<BlogEditor />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  const renderEditPostEditor = (id: string) => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[`/app/admin/blog/edit/${id}`]}>
          <Routes>
            <Route path="/app/admin/blog/edit/:id" element={<BlogEditor />} />
          </Routes>
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render new post form with empty inputs and load categories', async () => {
    renderNewPostEditor();

    expect(screen.getByText('New Post')).toBeInTheDocument();
    
    await waitFor(() => {
      expect(blogService.getCategories).toHaveBeenCalled();
    });

    expect(screen.getByPlaceholderText('Post title...')).toHaveValue('');
    expect(screen.getByPlaceholderText('post-url-slug')).toHaveValue('');
  });

  it('should load post details when editing an existing post', async () => {
    renderEditPostEditor('post-123');

    await waitFor(() => {
      expect(blogService.getById).toHaveBeenCalledWith('post-123');
    });

    expect(screen.getByPlaceholderText('Post title...')).toHaveValue('Existing Post Title');
    expect(screen.getByPlaceholderText('post-url-slug')).toHaveValue('existing-post-title');
    expect(screen.getByTestId('wysiwyg-editor')).toHaveValue('Existing post content goes here.');
  });

  it('should trigger blogService.create on publish action for new post', async () => {
    vi.mocked(blogService.create).mockResolvedValue({ id: 'new-id-456' } as unknown as BlogPost);
    renderNewPostEditor();

    fireEvent.change(screen.getByPlaceholderText('Post title...'), {
      target: { value: 'New Post Title' },
    });
    fireEvent.change(screen.getByTestId('wysiwyg-editor'), {
      target: { value: 'Hello TDD testing world!' },
    });

    // Save draft
    const saveBtn = screen.getByRole('button', { name: /Save Draft/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(blogService.create).toHaveBeenCalledWith(expect.objectContaining({
        title: 'New Post Title',
        content: 'Hello TDD testing world!',
        status: 'draft',
      }));
      expect(mockToast).toHaveBeenCalledWith({ title: 'Post created successfully' });
      expect(mockNavigate).toHaveBeenCalledWith('/app/admin/blog');
    });
  });

  it('should trigger blogService.update on save action for existing post', async () => {
    vi.mocked(blogService.update).mockResolvedValue({} as unknown as BlogPost);
    renderEditPostEditor('post-123');

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Post title...')).toHaveValue('Existing Post Title');
    });

    fireEvent.change(screen.getByPlaceholderText('Post title...'), {
      target: { value: 'Updated Post Title' },
    });

    const saveBtn = screen.getByRole('button', { name: /Save Draft/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(blogService.update).toHaveBeenCalledWith('post-123', expect.objectContaining({
        title: 'Updated Post Title',
      }));
      expect(mockToast).toHaveBeenCalledWith({ title: 'Post updated successfully' });
    });
  });

  it('sends null for fields emptied while editing so the old value is cleared', async () => {
    vi.mocked(blogService.update).mockResolvedValue({} as unknown as BlogPost);
    vi.mocked(blogService.getById).mockResolvedValue({
      ...mockBlogPost,
      featured_image: 'https://example.com/old.png',
    } as unknown as BlogPost);
    renderEditPostEditor('post-123');

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Ringkasan singkat untuk post ini...')).toHaveValue('Existing post excerpt.');
    });

    fireEvent.change(screen.getByPlaceholderText('Ringkasan singkat untuk post ini...'), { target: { value: '' } });
    fireEvent.change(screen.getByPlaceholderText('Judul SEO kustom'), { target: { value: '' } });
    fireEvent.change(screen.getByPlaceholderText('Deskripsi SEO kustom'), { target: { value: '' } });
    fireEvent.change(screen.getByTestId('featured-image-input'), { target: { value: '' } });

    fireEvent.click(screen.getByRole('button', { name: /Save Draft/i }));

    await waitFor(() => {
      expect(blogService.update).toHaveBeenCalledWith('post-123', expect.objectContaining({
        excerpt: null,
        meta_title: null,
        meta_description: null,
        featured_image: null,
      }));
    });
  });

  it('shows the stored schedule in local time', async () => {
    vi.mocked(blogService.getById).mockResolvedValue({
      ...mockBlogPost,
      status: 'scheduled',
      published_at: '2026-11-12T03:00:00.000Z',
    } as unknown as BlogPost);
    renderEditPostEditor('post-123');

    await waitFor(() => {
      expect(screen.getByLabelText(/Jadwalkan Untuk/)).toHaveValue('2026-11-12T10:00');
    });
  });

  it('should recover unsaved draft from localStorage if user confirms', async () => {
    vi.spyOn(window, 'confirm').mockImplementation(() => true);
    
    const draftData = {
      title: 'Unsaved Local Title',
      slug: 'unsaved-local-title',
      content: 'Local backup content.',
      excerpt: 'Local excerpt',
      categoryId: '',
      metaTitle: '',
      metaDescription: '',
      status: 'draft',
      publishedAt: '',
      featuredImage: '',
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem('blog-draft-new', JSON.stringify(draftData));

    renderNewPostEditor();

    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('Draf yang belum tersimpan ditemukan'));
    });

    expect(screen.getByPlaceholderText('Post title...')).toHaveValue('Unsaved Local Title');
    expect(screen.getByPlaceholderText('post-url-slug')).toHaveValue('unsaved-local-title');
    expect(screen.getByTestId('wysiwyg-editor')).toHaveValue('Local backup content.');
  });
});
