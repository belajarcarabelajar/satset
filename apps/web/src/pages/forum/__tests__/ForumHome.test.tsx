import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import ForumHome from '../ForumHome';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// ─── Router ───────────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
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
const mockGetCategories = vi.fn();
const mockGetLatestThreads = vi.fn();
const mockGetThreadById = vi.fn();
vi.mock('@/services/ForumService', () => ({
  forumService: {
    getCategories: (...args: unknown[]) => mockGetCategories(...args),
    getLatestThreads: (...args: unknown[]) => mockGetLatestThreads(...args),
    getThreadById: (...args: unknown[]) => mockGetThreadById(...args),
  },
}));

// ─── Supabase ─────────────────────────────────────────────────────────────────
const mockRemoveChannel = vi.fn();
const mockSubscribe = vi.fn();
const mockOn = vi.fn();
const mockChannel = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: (...args: unknown[]) => mockChannel(...args),
    removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
  },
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
    <div data-testid={`forum-skeleton-${variant}`}>Loading skeleton...</div>
  ),
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  {
    id: 'cat-1',
    name: 'Pengumuman',
    slug: 'pengumuman',
    description: 'Pengumuman resmi tim Satset',
    icon: '📢',
    color: '#f59e0b',
    is_restricted: true,
    thread_count: 5,
    sort_order: 1,
  },
  {
    id: 'cat-2',
    name: 'Diskusi Umum',
    slug: 'diskusi-umum',
    description: 'Ruang bebas berdiskusi',
    icon: '💬',
    color: '#6366f1',
    is_restricted: false,
    thread_count: 42,
    sort_order: 2,
  },
];

const THREADS = [
  {
    id: 'thread-1',
    title: 'Selamat datang di forum!',
    content: 'Ini adalah thread pertama.',
    is_pinned: true,
    is_locked: false,
    reply_count: 3,
    view_count: 100,
    created_at: new Date().toISOString(),
    last_reply_at: null,
    profiles: { display_name: 'Admin User', avatar_url: null },
    forum_categories: { name: 'Pengumuman', slug: 'pengumuman', color: '#f59e0b', icon: '📢' },
  },
  {
    id: 'thread-2',
    title: 'Tips notetaking efektif',
    content: 'Berikut beberapa tips...',
    is_pinned: false,
    is_locked: false,
    reply_count: 10,
    view_count: 250,
    created_at: new Date().toISOString(),
    last_reply_at: null,
    profiles: { display_name: 'Regular User', avatar_url: null },
    forum_categories: { name: 'Diskusi Umum', slug: 'diskusi-umum', color: '#6366f1', icon: '💬' },
  },
];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function setupChannelMock() {
  mockOn.mockReturnValue({ subscribe: mockSubscribe });
  mockSubscribe.mockReturnValue({});
  mockChannel.mockReturnValue({ on: mockOn });
}

function renderForumHome() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/app/community/forum']}>
        <ForumHome />
      </MemoryRouter>
    </HelmetProvider>
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ForumHome Page — TDD Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default: authenticated user with confirmed email
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'user@example.com', email_confirmed_at: '2024-01-01T00:00:00Z' },
    });

    // Default: successful data fetch
    mockGetCategories.mockResolvedValue(CATEGORIES);
    mockGetLatestThreads.mockResolvedValue(THREADS);

    setupChannelMock();
  });

  it('should render the loading skeleton while data is being fetched', async () => {
    // Never resolves during render — keeps loading state
    mockGetCategories.mockReturnValue(new Promise(() => {}));
    mockGetLatestThreads.mockReturnValue(new Promise(() => {}));

    renderForumHome();

    expect(screen.getByTestId('forum-skeleton-home')).toBeInTheDocument();
  });

  it('should render the page header with h1, description, and action buttons', async () => {
    renderForumHome();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Forum Komunitas/i })).toBeInTheDocument();
    });

    expect(screen.getByText(/Diskusi, tanya jawab, dan berbagi ide dengan komunitas Satset/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Buat Thread Baru/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kembali mencatat/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Home/i })).toBeInTheDocument();
  });

  it('should render categories grid after data loads', async () => {
    renderForumHome();

    await waitFor(() => {
      expect(screen.getByText('Pengumuman')).toBeInTheDocument();
      expect(screen.getByText('Diskusi Umum')).toBeInTheDocument();
    });

    // Descriptions
    expect(screen.getByText('Pengumuman resmi tim Satset')).toBeInTheDocument();
    expect(screen.getByText('Ruang bebas berdiskusi')).toBeInTheDocument();

    // Thread counts
    expect(screen.getByText('5 thread')).toBeInTheDocument();
    expect(screen.getByText('42 thread')).toBeInTheDocument();

    // Restricted category badge
    expect(screen.getByText('✏️ Admin')).toBeInTheDocument();
  });

  it('should render the latest threads section with ThreadCards', async () => {
    renderForumHome();

    await waitFor(() => {
      expect(screen.getByTestId('thread-card-thread-1')).toBeInTheDocument();
      expect(screen.getByTestId('thread-card-thread-2')).toBeInTheDocument();
    });

    expect(screen.getByText('Thread Terbaru')).toBeInTheDocument();
  });

  it('should render empty threads state when no threads are returned', async () => {
    mockGetLatestThreads.mockResolvedValue([]);
    renderForumHome();

    await waitFor(() => {
      expect(screen.getByText(/Belum ada thread. Jadilah yang pertama/i)).toBeInTheDocument();
    });
  });

  it('should show error toast when data fetch fails', async () => {
    mockGetCategories.mockRejectedValue(new Error('Network error'));
    renderForumHome();

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal memuat data forum', variant: 'destructive' })
      );
    });
  });

  it('should navigate to /app when "Kembali mencatat" is clicked', async () => {
    renderForumHome();

    await waitFor(() => screen.getByRole('button', { name: /Kembali mencatat/i }));
    fireEvent.click(screen.getByRole('button', { name: /Kembali mencatat/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/app');
  });

  it('should navigate to / when "Home" is clicked', async () => {
    renderForumHome();

    await waitFor(() => screen.getByRole('button', { name: /^Home$/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Home$/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should navigate to category page when a category card is clicked', async () => {
    renderForumHome();

    await waitFor(() => screen.getByText('Diskusi Umum'));
    // Find the card by its role="button" and the category name
    const categoryCard = screen
      .getByText('Diskusi Umum')
      .closest('[role="button"]');
    expect(categoryCard).not.toBeNull();
    fireEvent.click(categoryCard!);
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/c/diskusi-umum');
  });

  it('should trigger category navigation on Enter key press on category card', async () => {
    renderForumHome();

    await waitFor(() => screen.getByText('Pengumuman'));
    const categoryCard = screen.getByText('Pengumuman').closest('[role="button"]');
    expect(categoryCard).not.toBeNull();
    fireEvent.keyDown(categoryCard!, { key: 'Enter' });
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/c/pengumuman');
  });

  it('should navigate to /auth when unauthenticated user clicks Buat Thread Baru', async () => {
    mockUseSupabaseAuth.mockReturnValue({ user: null });
    mockGetCategories.mockResolvedValue([]);
    mockGetLatestThreads.mockResolvedValue([]);

    renderForumHome();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread Baru/i }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread Baru/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should show toast when user has unconfirmed email and tries to create thread', async () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'unverified@example.com', email_confirmed_at: null },
    });
    renderForumHome();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread Baru/i }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread Baru/i }));

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Verifikasi Email Diperlukan', variant: 'destructive' })
    );
  });

  it('should navigate to /app/community/forum/new when verified user clicks Buat Thread Baru', async () => {
    renderForumHome();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread Baru/i }));
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread Baru/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/new');
  });

  it('should subscribe to realtime channel on mount and remove it on unmount', async () => {
    const { unmount } = renderForumHome();

    await waitFor(() => {
      expect(mockChannel).toHaveBeenCalledWith('forum-threads-home');
    });

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  it('should inject Helmet title and meta description', async () => {
    renderForumHome();

    await waitFor(() => {
      expect(document.title).toBe('Forum Komunitas — Satset Notetaking');
    });
  });
});
