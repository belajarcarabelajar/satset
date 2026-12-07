import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Usage from '../Usage';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

vi.setConfig({ testTimeout: 60000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock hooks
const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

const mockUseSubscription = vi.fn();
vi.mock('@/hooks/useSubscription', async () => {
  const actual = await vi.importActual('@/hooks/useSubscription');
  return {
    ...actual,
    useSubscription: () => mockUseSubscription(),
  };
});

// Mock the api client
let mockUserUsageData: Record<string, unknown>[] = [];
let mockNotesCount: number = 0;
let mockFetchUsageError: unknown = null;
let mockFetchNotesError: unknown = null;

const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockMaybeSingle = vi.fn();
const mockLimit = vi.fn();
const mockOrder = vi.fn();

const mockFrom = vi.fn((table: string) => {
  const result = () => {
    if (table === 'user_usage') {
      return { data: mockFetchUsageError ? null : mockUserUsageData, error: mockFetchUsageError };
    } else if (table === 'notes') {
      return { count: mockFetchNotesError ? null : mockNotesCount, error: mockFetchNotesError };
    }
    return { data: null, error: null };
  };
  const chain = {
    select: vi.fn((fields: string, options?: unknown) => {
      mockSelect(table, fields, options);
      return chain;
    }),
    eq: vi.fn((field: string, val: unknown) => {
      mockEq(table, field, val);
      return chain;
    }),
    maybeSingle: vi.fn(async () => {
      return mockMaybeSingle(table);
    }),
    order: vi.fn((field: string, opts: unknown) => {
      mockOrder(table, field, opts);
      return chain;
    }),
    limit: vi.fn(async (n: number) => {
      return mockLimit(table, n);
    }),
    // The Usage section awaits the query right after eq(); the Statistik section chains on.
    then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
      Promise.resolve(result()).then(resolve, reject),
  };
  return chain;
});

vi.mock('@/api/client', () => ({
  api: {
    from: (table: string) => mockFrom(table),
  },
}));

describe('Usage Page - Comprehensive TDD Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserUsageData = [];
    mockNotesCount = 0;
    mockFetchUsageError = null;
    mockFetchNotesError = null;

    // Default authenticated state
    mockUseAuth.mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com' },
      isLoading: false,
    });

    // Default free plan state
    mockUseSubscription.mockReturnValue({
      currentTier: 'free',
      isLoading: false,
      isPro: false,
      isTeam: false,
      isCreatorBypass: false,
    });
  });

  const renderUsage = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/usage']}>
          <Usage />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render loading skeleton/state initially when authLoading or subLoading is true', () => {
    // Case 1: Auth is loading
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: true,
    });
    const { unmount } = renderUsage();
    expect(screen.getByText(/Loading.../i)).toBeInTheDocument();
    unmount();

    // Case 2: Subscription is loading
    mockUseAuth.mockReturnValue({
      user: { id: 'user-123' },
      isLoading: false,
    });
    mockUseSubscription.mockReturnValue({
      currentTier: 'free',
      isLoading: true,
    });
    renderUsage();
    expect(screen.getByText(/Loading.../i)).toBeInTheDocument();
  });

  it('should redirect unauthenticated users to /auth', () => {
    mockUseAuth.mockReturnValue({
      user: null,
      isLoading: false,
    });

    renderUsage();
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should fetch and render metrics correctly for Free Plan', async () => {
    mockNotesCount = 20; // 20 out of 50
    mockUserUsageData = [
      { metric_name: 'ai_title', usage_count: 5, reset_at: '2026-06-01T12:00:00Z' },
      { metric_name: 'ai_labels', usage_count: 10, reset_at: '2026-06-01T12:00:00Z' }, // 100% reached
    ];

    renderUsage();

    // Check heading
    expect(screen.getByRole('heading', { name: /Usage & Limits/i })).toBeInTheDocument();
    
    // Check package name
    expect(screen.getByText('Free Plan')).toBeInTheDocument();

    // Check Upgrade Package button is visible
    expect(screen.getByRole('button', { name: /Upgrade Paket/i })).toBeInTheDocument();

    // Wait for the data loading to complete
    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalledWith('user_usage');
      expect(mockFrom).toHaveBeenCalledWith('notes');
    });

    // Check note metrics
    expect(screen.getByText('Note Storage')).toBeInTheDocument();
    // PersonalStats also queries notes, so the call check above can pass before the count arrives.
    expect(await screen.findByText('20 / 50')).toBeInTheDocument();

    // Check AI title usage (5 out of 10)
    expect(screen.getByText('AI Title Generation')).toBeInTheDocument();
    expect(screen.getByText('5 / 10')).toBeInTheDocument();

    // Check AI labels usage (10 out of 10)
    expect(screen.getByText('AI Labels Generation')).toBeInTheDocument();
    expect(screen.getByText('10 / 10')).toBeInTheDocument();
    
    // Check limit reached text for ai_labels
    expect(screen.getByText(/Limit telah tercapai/i)).toBeInTheDocument();

    // Verify reset date is formatted in id-ID locale
    expect(screen.getAllByText(/Reset pada:/i)[0]).toBeInTheDocument();
  });

  it('should support manual refresh of usage metrics', async () => {
    renderUsage();

    // The Statistik section also calls the api, so only the Usage section's table is counted.
    const usageFetches = () => mockFrom.mock.calls.filter(([table]) => table === 'user_usage').length;

    // Wait for initial fetch to finish and isLoading to become false
    await waitFor(() => {
      expect(usageFetches()).toBe(1);
    });

    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    expect(refreshBtn).toBeInTheDocument();

    // Click refresh
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      // It should trigger api fetches again
      expect(usageFetches()).toBe(2); // 1 initially + 1 on refresh
    });
  });

  it('should navigate back to profile when back arrow is clicked', () => {
    renderUsage();

    const backBtn = screen.getAllByRole('button')[0]; // ArrowLeft button is the first button in header
    fireEvent.click(backBtn);

    expect(mockNavigate).toHaveBeenCalledWith('/app/profile');
  });

  it('should render all limits as unlimited with Creator Bypass plan', async () => {
    mockUseSubscription.mockReturnValue({
      currentTier: 'team',
      isLoading: false,
      isPro: true,
      isTeam: true,
      isCreatorBypass: true,
    });

    renderUsage();

    expect(screen.getByText('Creator (Unlimited) Plan')).toBeInTheDocument();
    
    // Upgrade button should not be present
    expect(screen.queryByRole('button', { name: /Upgrade Paket/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalled();
    });

    // Check presence of Unlimited badges
    const unlimitedBadges = screen.getAllByText('Unlimited');
    expect(unlimitedBadges.length).toBeGreaterThan(0);
    
    // Without batasan text
    expect(screen.getAllByText('Tanpa batasan pemakaian')[0]).toBeInTheDocument();
  });

  it('shows the Penggunaan section before the Statistik section', async () => {
    renderUsage();

    const penggunaan = await screen.findByRole('heading', { name: 'Penggunaan' });
    const statistik = screen.getByRole('heading', { name: 'Statistik' });
    expect(penggunaan.compareDocumentPosition(statistik) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('should inject correct Helmet SEO metadata', async () => {
    renderUsage();

    await waitFor(() => {
      expect(document.title).toBe('Usage & Limits - Satset Note-taking');
      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('noindex, nofollow');
    });
  });
});

// Statistik section: the former /app/stats page, now the second section of /app/usage
const mockUser = {
  id: 'user-123',
  email: 'test@satset.com',
  user_metadata: {
    name: 'Wawan Kurniawan',
    avatar_url: 'https://example.com/avatar.png',
  },
};

describe('Statistik section', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserUsageData = [];
    mockNotesCount = 0;
    mockFetchUsageError = null;
    mockFetchNotesError = null;
    mockUseAuth.mockReturnValue({ user: mockUser, isLoading: false });
    mockUseSubscription.mockReturnValue({
      currentTier: 'free',
      isLoading: false,
      isPro: false,
      isTeam: false,
      isCreatorBypass: false,
    });

    // Mock window/Blob APIs for export download triggers
    global.URL.createObjectURL = vi.fn(() => 'blob:https://satset.belajarcarabelajar.com/stats-id');
    global.URL.revokeObjectURL = vi.fn();

    // Setup mock resolution defaults
    mockMaybeSingle.mockImplementation(async (table) => {
      if (table === 'user_stats') {
        return {
          data: {
            total_notes: 42,
            total_words: 8400,
            streak_days: 7,
            total_xp: 3200,
            current_level: 5,
          },
          error: null,
        };
      }
      return { data: null, error: null };
    });

    mockLimit.mockImplementation(async (table, _n) => {
      if (table === 'notes') {
        // Return 3 notes representing different tags, peak hours, and days timezone-resiliently
        const d1 = new Date();
        d1.setHours(14, 0, 0, 0);
        const d2 = new Date();
        d2.setHours(14, 30, 0, 0);
        const d3 = new Date();
        d3.setHours(15, 0, 0, 0);

        return {
          data: [
            { labels: ['work', 'important'], timestamp: d1.getTime() },
            { labels: ['work'], timestamp: d2.getTime() },
            { labels: ['personal'], timestamp: d3.getTime() },
          ],
          error: null,
        };
      }
      return { data: null, error: null };
    });
  });

  const renderStats = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/usage']}>
          <Usage />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render loading skeleton UI initially when data fetches are in progress', async () => {
    // Hang queries indefinitely to force loading state
    let resolveDb: (value: unknown) => void;
    const dbPromise = new Promise((r) => { resolveDb = r as (value: unknown) => void; });
    mockMaybeSingle.mockReturnValue(dbPromise);

    renderStats();

    // Verify presence of database download progress text and skeletal visual blocks
    expect(screen.getByText('Mengunduh histori dari database...')).toBeInTheDocument();
    
    // Cleanup and let promise resolve to prevent memory leak / test hanging
    resolveDb({ data: null, error: null });
  });

  it('should load user stats and frequency trends from the API and render metrics correctly', async () => {
    renderStats();

    // 1. Authoritative totals (user_stats table)
    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument(); // Total Notes
    });
    expect(screen.getByText(/8[.,]400/)).toBeInTheDocument(); // Total Words (formatted string check)
    expect(screen.getByText('7 days')).toBeInTheDocument(); // Current Streak
    expect(screen.getByText('200')).toBeInTheDocument(); // Avg Words/Note: 8400 / 42 = 200

    // 2. Frequency insights (notes table)
    expect(screen.getByText('work')).toBeInTheDocument();
    expect(screen.getByText('important')).toBeInTheDocument();
    expect(screen.getByText('personal')).toBeInTheDocument();

    // Peak Hour calculation check (two notes at 14:00 vs one note at 15:00)
    expect(screen.getByText('14:00 - 15:00')).toBeInTheDocument();
  });

  it('should redirect user back to the application dashboard when the back button is clicked', async () => {
    renderStats();

    // Await database fetch loading resolution
    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });

    // Bottom block button "Kembali ke Beranda"
    const homeBtn = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(homeBtn).toBeInTheDocument();
    fireEvent.click(homeBtn);
    expect(mockNavigate).toHaveBeenLastCalledWith('/app');
  });

  it('should support dynamic text exporting of note-taking metrics and initiate document download', async () => {
    renderStats();

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });

    // Spy on document element creation to assert download anchor insertion
    const spyAnchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const exportBtn = screen.getByRole('button', { name: /Export Stats/i });
    expect(exportBtn).toBeInTheDocument();
    fireEvent.click(exportBtn);

    // Verify object URL creation
    expect(global.URL.createObjectURL).toHaveBeenCalled();
    expect(spyAnchorClick).toHaveBeenCalled();
    expect(global.URL.revokeObjectURL).toHaveBeenCalled();
  });
});
