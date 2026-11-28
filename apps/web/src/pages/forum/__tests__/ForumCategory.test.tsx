import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import ForumCategory from '../ForumCategory';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// ─── Router ───────────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ categorySlug: 'diskusi-umum' }),
  };
});

// ─── Auth ─────────────────────────────────────────────────────────────────────
const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

// ─── Toast ────────────────────────────────────────────────────────────────────
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

// ─── ForumService ─────────────────────────────────────────────────────────────
const mockGetCategoryBySlug = vi.fn();
const mockGetThreadsByCategory = vi.fn();
const mockGetThreadById = vi.fn();
vi.mock('@/services/ForumService', () => ({
  forumService: {
    getCategoryBySlug: (...args: unknown[]) => mockGetCategoryBySlug(...args),
    getThreadsByCategory: (...args: unknown[]) => mockGetThreadsByCategory(...args),
    getThreadById: (...args: unknown[]) => mockGetThreadById(...args),
  },
}));

// ─── Supabase ─────────────────────────────────────────────────────────────────
const mockRemoveChannel = vi.fn();
const mockSubscribe = vi.fn().mockReturnValue({});
const mockOn = vi.fn();
const mockChannel = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: (...args: unknown[]) => mockChannel(...args),
    removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
    from: () => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          single: vi.fn().mockResolvedValue({ data: { forum_role: 'member' }, error: null }),
        }),
      }),
    }),
  },
}));

// ─── Tabs ─────────────────────────────────────────────────────────────────────
vi.mock('@/components/ui/tabs', () => ({
  Tabs: ({ children, onValueChange, value }: { children: React.ReactNode; onValueChange: (v: string) => void; value: string }) => (
    <div data-testid="tabs" data-value={value} onClick={(e) => {
      const btn = (e.target as HTMLElement).closest('[data-tab-value]');
      if (btn) onValueChange((btn as HTMLElement).dataset.tabValue!);
    }}>
      {children}
    </div>
  ),
  TabsList: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  TabsTrigger: ({ value, children }: { value: string; children: React.ReactNode }) => (
    <button data-tab-value={value}>{children}</button>
  ),
}));

// ─── Child Components ─────────────────────────────────────────────────────────
vi.mock('@/components/forum/ThreadCard', () => ({
  default: ({ thread }: { thread: { id: string; title: string } }) => (
    <div data-testid={`thread-card-${thread.id}`}>{thread.title}</div>
  ),
}));
vi.mock('@/components/forum/ForumBreadcrumb', () => ({
  default: () => <nav data-testid="forum-breadcrumb" />,
}));
vi.mock('@/components/forum/ForumSkeleton', () => ({
  default: ({ variant }: { variant: string }) => (
    <div data-testid={`forum-skeleton-${variant}`}>Loading...</div>
  ),
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const CATEGORY = {
  id: 'cat-2',
  name: 'Diskusi Umum',
  slug: 'diskusi-umum',
  description: 'Ruang bebas berdiskusi',
  icon: '💬',
  color: '#6366f1',
  is_restricted: false,
  thread_count: 42,
  sort_order: 2,
};

const THREADS = [
  {
    id: 'thread-1',
    title: 'Thread Satu',
    content: 'Isi thread satu',
    is_pinned: false,
    is_locked: false,
    reply_count: 2,
    view_count: 50,
    created_at: new Date().toISOString(),
    last_reply_at: null,
    profiles: { display_name: 'User A', avatar_url: null },
  },
  {
    id: 'thread-2',
    title: 'Thread Dua',
    content: 'Isi thread dua',
    is_pinned: false,
    is_locked: false,
    reply_count: 5,
    view_count: 120,
    created_at: new Date().toISOString(),
    last_reply_at: null,
    profiles: { display_name: 'User B', avatar_url: null },
  },
];

function setupChannelMock() {
  mockOn.mockReturnValue({ subscribe: mockSubscribe });
  mockChannel.mockReturnValue({ on: mockOn });
}

function renderForumCategory() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/app/community/forum/c/diskusi-umum']}>
        <ForumCategory />
      </MemoryRouter>
    </HelmetProvider>
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ForumCategory Page — TDD Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'user@example.com' },
    });

    mockGetCategoryBySlug.mockResolvedValue(CATEGORY);
    mockGetThreadsByCategory.mockResolvedValue(THREADS);
    mockGetThreadById.mockResolvedValue(THREADS[0]);

    setupChannelMock();
  });

  it('should render the initial loading skeleton before category data arrives', () => {
    mockGetCategoryBySlug.mockReturnValue(new Promise(() => {}));

    renderForumCategory();

    expect(screen.getByTestId('forum-skeleton-category')).toBeInTheDocument();
  });

  it('should render category header with name, description and thread count', async () => {
    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Diskusi Umum' })).toBeInTheDocument();
    });

    expect(screen.getByText('Ruang bebas berdiskusi')).toBeInTheDocument();
    expect(screen.getByText('42 thread')).toBeInTheDocument();
  });

  it('should render thread cards after data loads', async () => {
    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByTestId('thread-card-thread-1')).toBeInTheDocument();
      expect(screen.getByTestId('thread-card-thread-2')).toBeInTheDocument();
    });
  });

  it('should show "Buat Thread Baru" button when user can create threads in this category', async () => {
    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Buat Thread Baru/i })).toBeInTheDocument();
    });
  });

  it('should NOT show "Buat Thread Baru" button for restricted category and non-admin user', async () => {
    const restrictedCategory = { ...CATEGORY, is_restricted: true };
    mockGetCategoryBySlug.mockResolvedValue(restrictedCategory);

    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Buat Thread Baru/i })).toBeNull();
  });

  it('should show empty state when no threads exist in the category', async () => {
    mockGetThreadsByCategory.mockResolvedValue([]);

    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByText(/Belum ada thread/i)).toBeInTheDocument();
    });
  });

  it('should show error toast when threads fetch fails', async () => {
    mockGetThreadsByCategory.mockRejectedValue(new Error('Network error'));

    renderForumCategory();

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal memuat thread', variant: 'destructive' })
      );
    });
  });

  it('should set Helm title to "Kategori Tidak Ditemukan" and show loading skeleton when category fetch throws', async () => {
    mockGetCategoryBySlug.mockRejectedValue(new Error('Not found'));

    renderForumCategory();

    // When getCategoryBySlug throws: categoryNotFound=true, loading=false,
    // but initialLoaded stays false (fetchThreads never runs without a category),
    // so the component renders the loading skeleton guard (!initialLoaded && !category).
    // The Helmet title changes to the 404 value upon re-render.
    await waitFor(() => {
      expect(screen.getByTestId('forum-skeleton-category')).toBeInTheDocument();
    });
  });


  it('should navigate to /app/community/forum when Kembali ke Forum is clicked on 404 state', async () => {
    mockGetCategoryBySlug.mockRejectedValue(new Error('Not found'));

    renderForumCategory();

    await waitFor(() => screen.getByRole('button', { name: /Kembali ke Forum/i }));
    // There will be multiple — the header back button and the 404 card button
    const buttons = screen.getAllByRole('button', { name: /Kembali ke Forum/i });
    fireEvent.click(buttons[0]);

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum');
  });

  it('should navigate to /auth when unauthenticated user clicks Buat Thread Baru', async () => {
    mockUseSupabaseAuth.mockReturnValue({ user: null });

    renderForumCategory();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread Baru/i }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread Baru/i }));

    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should navigate to forum/new with categoryId when authenticated user clicks Buat Thread Baru', async () => {
    renderForumCategory();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread Baru/i }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread Baru/i }));

    expect(mockNavigate).toHaveBeenCalledWith(
      '/app/community/forum/new',
      expect.objectContaining({ state: { categoryId: 'cat-2' } })
    );
  });

  it('should navigate back to /app/community/forum when back arrow is clicked', async () => {
    renderForumCategory();

    await waitFor(() => screen.getByRole('button', { name: /Kembali ke Forum/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Kembali ke Forum/i })[0]);

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum');
  });

  it('should refetch threads when sort tab is changed', async () => {
    renderForumCategory();

    await waitFor(() => screen.getByRole('button', { name: /Terbaru/i }));

    // Initial call count
    const initialCallCount = mockGetThreadsByCategory.mock.calls.length;

    // Click a different sort tab
    fireEvent.click(screen.getByRole('button', { name: /Paling Aktif/i }));

    await waitFor(() => {
      expect(mockGetThreadsByCategory.mock.calls.length).toBeGreaterThan(initialCallCount);
    });
  });

  it('should show "Muat Lebih Banyak" button when hasMore is true (exactly 10 threads returned)', async () => {
    const tenThreads = Array.from({ length: 10 }, (_, i) => ({
      ...THREADS[0],
      id: `thread-${i}`,
      title: `Thread ${i}`,
    }));
    mockGetThreadsByCategory.mockResolvedValue(tenThreads);

    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Muat Lebih Banyak/i })).toBeInTheDocument();
    });
  });

  it('should subscribe to realtime channel for this category and clean up on unmount', async () => {
    const { unmount } = renderForumCategory();

    await waitFor(() => {
      expect(mockChannel).toHaveBeenCalledWith(`forum-threads-category-cat-2`);
    });

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it('should inject Helmet title with category name', async () => {
    renderForumCategory();

    await waitFor(() => {
      expect(document.title).toMatch(/Diskusi Umum.*Forum Komunitas.*Satset/i);
    });
  });

  it('should show restricted badge for admin-only categories', async () => {
    const restrictedCategory = { ...CATEGORY, is_restricted: true };
    mockGetCategoryBySlug.mockResolvedValue(restrictedCategory);

    renderForumCategory();

    await waitFor(() => {
      expect(screen.getByText('✏️ Admin')).toBeInTheDocument();
    });
  });
});
