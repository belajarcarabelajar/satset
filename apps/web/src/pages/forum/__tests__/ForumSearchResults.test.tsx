import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import ForumSearchResults from '../ForumSearchResults';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// ─── Router ───────────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
let mockSearchParams = new URLSearchParams('q=catatan');

vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useSearchParams: () => [mockSearchParams, vi.fn()],
  };
});

// ─── Toast ────────────────────────────────────────────────────────────────────
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

// ─── queryUtils ───────────────────────────────────────────────────────────────
vi.mock('@/lib/queryUtils', () => ({
  safeOrIlike: (field: string, value: string) => `${field}.ilike.%${value}%`,
}));

// ─── Supabase ─────────────────────────────────────────────────────────────────
const mockFromFn = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFromFn(...args),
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
vi.mock('@/components/forum/ForumSearch', () => ({
  default: ({ defaultValue, onSearch }: { defaultValue: string; onSearch: (q: string) => void }) => (
    <div data-testid="forum-search">
      <input
        data-testid="search-input"
        defaultValue={defaultValue}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onSearch((e.target as HTMLInputElement).value);
        }}
      />
      <button
        onClick={() => {
          const input = document.querySelector('[data-testid="search-input"]') as HTMLInputElement;
          onSearch(input?.value ?? '');
        }}
      >
        Cari
      </button>
    </div>
  ),
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const makeThread = (id: string, title: string) => ({
  id,
  title,
  content: `Konten thread ${id} membahas tentang ${title}`,
  is_pinned: false,
  is_locked: false,
  reply_count: 2,
  view_count: 15,
  created_at: new Date(Date.now() - 7200000).toISOString(),
  last_reply_at: new Date(Date.now() - 3600000).toISOString(),
  profiles: { display_name: 'Pengguna Satu', avatar_url: null },
  forum_categories: { name: 'Diskusi Umum', slug: 'diskusi-umum', color: '#3b82f6', icon: '💬' },
});

const THREADS = [
  makeThread('thread-1', 'Cara membuat catatan efektif'),
  makeThread('thread-2', 'Tips catatan harian untuk produktivitas'),
];

// Build a fluent Supabase query chain that resolves when awaited.
// Pattern: from().select().or().range() → assigns queryBuilder
//          queryBuilder.order() → returns queryBuilder
//          await queryBuilder → resolves to the mocked value
const buildQueryChain = (resolvedValue: unknown) => {
  const chain: Record<string, unknown> = {
    select: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    // Make the chain thenable so `await queryBuilder` resolves correctly
    then: (resolve: (v: unknown) => void) => {
      resolve(resolvedValue);
    },
  };
  return chain;
};

const renderPage = (searchQuery = 'catatan') => {
  mockSearchParams = new URLSearchParams(`q=${encodeURIComponent(searchQuery)}`);
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/app/community/forum/search?q=${encodeURIComponent(searchQuery)}`]}>
        <ForumSearchResults />
      </MemoryRouter>
    </HelmetProvider>
  );
};

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ForumSearchResults', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default: returns 2 threads with count
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: THREADS, count: 2, error: null })
    );
  });

  // ── Loading state ────────────────────────────────────────────────────────
  it('shows loading spinner while fetching results', () => {
    mockFromFn.mockReturnValue({
      select: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      range: vi.fn().mockReturnThis(),
      // Non-resolving thenable — component stays in loading state
      then: (_resolve: unknown) => { /* never resolves */ },
    });

    renderPage();

    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  // ── Results rendering ────────────────────────────────────────────────────
  it('renders thread results after loading', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('thread-card-thread-1')).toBeInTheDocument();
    });

    expect(screen.getByTestId('thread-card-thread-2')).toBeInTheDocument();
    expect(screen.getByText('Cara membuat catatan efektif')).toBeInTheDocument();
    expect(screen.getByText('Tips catatan harian untuk produktivitas')).toBeInTheDocument();
  });

  it('displays correct result count', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Ditemukan 2 thread/)).toBeInTheDocument();
    });
  });

  it('renders page title with query in Helmet', async () => {
    renderPage('catatan');

    await waitFor(() => {
      expect(document.title).toContain('catatan');
    });
  });

  it('renders ForumSearch with current query pre-filled', async () => {
    renderPage('catatan');

    await waitFor(() => {
      expect(screen.getByTestId('forum-search')).toBeInTheDocument();
    });

    const input = screen.getByTestId('search-input') as HTMLInputElement;
    expect(input.defaultValue).toBe('catatan');
  });

  it('renders breadcrumb navigation', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('forum-breadcrumb')).toBeInTheDocument();
    });
  });

  // ── Back navigation ──────────────────────────────────────────────────────
  it('navigates to forum when Kembali ke Forum is clicked', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Kembali ke Forum/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kembali ke Forum/ }));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum');
  });

  // ── Sort options ─────────────────────────────────────────────────────────
  it('shows sort buttons when results are available', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Paling Relevan')).toBeInTheDocument();
    });
    expect(screen.getByText('Terbaru')).toBeInTheDocument();
  });

  it('switches sort to Terbaru on click and triggers refetch', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Terbaru')).toBeInTheDocument();
    });

    const callsBefore = mockFromFn.mock.calls.length;
    fireEvent.click(screen.getByText('Terbaru'));

    await waitFor(() => {
      expect(mockFromFn.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  // ── Empty state ──────────────────────────────────────────────────────────
  it('shows empty state when no threads match query', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: [], count: 0, error: null })
    );

    renderPage('tidakadahasilnya');

    await waitFor(() => {
      expect(screen.getByText(/Tidak ditemukan thread untuk/)).toBeInTheDocument();
    });
    // The empty state page has two "Kembali ke Forum" buttons (back button + card button)
    expect(screen.getAllByRole('button', { name: /Kembali ke Forum/ }).length).toBeGreaterThanOrEqual(1);
  });

  it('shows "Tidak ada hasil ditemukan" count text for empty results', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: [], count: 0, error: null })
    );

    renderPage('tidakadahasilnya');

    await waitFor(() => {
      expect(screen.getByText('Tidak ada hasil ditemukan')).toBeInTheDocument();
    });
  });

  // ── No query state ───────────────────────────────────────────────────────
  it('shows empty search prompt when no query is provided', async () => {
    mockSearchParams = new URLSearchParams('');
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: [], count: 0, error: null })
    );

    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/community/forum/search']}>
          <ForumSearchResults />
        </MemoryRouter>
      </HelmetProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Mulai Pencarian')).toBeInTheDocument();
    });
  });

  // ── Load more ────────────────────────────────────────────────────────────
  it('shows Muat Lebih Banyak button when more results exist', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: THREADS, count: 25, error: null })
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Muat Lebih Banyak/ })).toBeInTheDocument();
    });
  });

  it('does NOT show Muat Lebih Banyak when all results are loaded', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: THREADS, count: 2, error: null })
    );

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('thread-card-thread-1')).toBeInTheDocument();
    });

    expect(screen.queryByRole('button', { name: /Muat Lebih Banyak/ })).not.toBeInTheDocument();
  });

  it('triggers load-more fetch when Muat Lebih Banyak is clicked', async () => {
    const moreThreads = [makeThread('thread-3', 'Thread ketiga tentang catatan')];
    let callCount = 0;

    mockFromFn.mockImplementation(() => {
      callCount++;
      if (callCount === 1) {
        // Initial fetch: 2 threads out of 15 total
        return buildQueryChain({ data: THREADS, count: 15, error: null });
      }
      // Load more fetch
      return buildQueryChain({ data: moreThreads, count: 15, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Muat Lebih Banyak/ })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Muat Lebih Banyak/ }));

    await waitFor(() => {
      expect(screen.getByTestId('thread-card-thread-3')).toBeInTheDocument();
    });
  });

  // ── Search navigation ────────────────────────────────────────────────────
  it('navigates to search URL when a new search is performed', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('forum-search')).toBeInTheDocument();
    });

    const input = screen.getByTestId('search-input') as HTMLInputElement;
    input.value = 'belajar bersama';

    fireEvent.click(screen.getByText('Cari'));

    expect(mockNavigate).toHaveBeenCalledWith(
      expect.stringContaining('/app/community/forum/search?q=')
    );
  });

  // ── Error handling ───────────────────────────────────────────────────────
  it('shows error toast when query fails', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: null, count: null, error: { message: 'DB connection failed' } })
    );

    renderPage();

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Gagal memuat hasil pencarian',
          variant: 'destructive',
        })
      );
    });
  });
});
