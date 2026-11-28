import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Stats from '../Stats';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for heavy VPS CPU loads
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

// Mock useSupabaseAuth hook
const mockUser = {
  id: 'user-123',
  email: 'test@satset.com',
  user_metadata: {
    name: 'Wawan Kurniawan',
    avatar_url: 'https://example.com/avatar.png',
  },
};
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({
    user: mockUser,
  }),
}));

// Mock Supabase client query chains
const mockMaybeSingle = vi.fn();
const mockLimit = vi.fn();
const mockOrder = vi.fn();
const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockRemoveChannel = vi.fn();

const mockFrom = vi.fn((table: string) => {
  const chain = {
    select: vi.fn((fields: string) => {
      mockSelect(table, fields);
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
  };
  return chain;
});

const mockChannel = vi.fn((_name: string) => {
  const chan = {
    on: vi.fn((_event: string, _filter: unknown, _callback: () => void) => {
      return chan;
    }),
    subscribe: vi.fn(() => {
      return chan;
    }),
  };
  return chan;
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (table: string) => mockFrom(table),
    channel: (name: string) => mockChannel(name),
    removeChannel: (chan: unknown) => mockRemoveChannel(chan),
  },
}));

describe('Stats Page - Comprehensive Functional, Analytics, Realtime & SEO Helmet Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();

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
        <MemoryRouter initialEntries={['/app/stats']}>
          <Stats />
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

  it('should load user stats and frequency trends from Supabase and render metrics correctly', async () => {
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

  it('should redirect user back to the application dashboard when back buttons are clicked', async () => {
    renderStats();

    // Await database fetch loading resolution
    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });

    // Top icon back button
    const backBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-arrow-left'));
    expect(backBtn).toBeDefined();
    if (backBtn) {
      fireEvent.click(backBtn);
      expect(mockNavigate).toHaveBeenCalledWith('/app');
    }

    // Bottom block button "Kembali ke Beranda"
    const homeBtn = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(homeBtn).toBeInTheDocument();
    fireEvent.click(homeBtn);
    expect(mockNavigate).toHaveBeenLastCalledWith('/app');
  });

  it('should register a realtime subscription channel on user_stats table and dispose it cleanly on unmount', async () => {
    const { unmount } = renderStats();

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });

    // Check channel subscription trigger
    expect(mockChannel).toHaveBeenCalledWith('stats_page_realtime');

    // Unmount page
    unmount();

    // Verify realtime channel deletion cleanup
    expect(mockRemoveChannel).toHaveBeenCalled();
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

  it('should inject correct Helmet SEO metadata, Open Graph, and Twitter social tags', async () => {
    renderStats();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the canonical link (same flake as the Integrations test).
    await waitFor(() => {
      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/stats');

      expect(document.title).toBe('Personal Analytics - Satset Note-taking');

      const ogTitle = document.querySelector('meta[property="og:title"]');
      expect(ogTitle).toBeInTheDocument();
      expect(ogTitle?.getAttribute('content')).toBe('Personal Analytics - Satset Note-taking');

      const twitterCreator = document.querySelector('meta[name="twitter:creator"]');
      expect(twitterCreator).toBeInTheDocument();
      expect(twitterCreator?.getAttribute('content')).toBe('@belajarcarabelajar');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('noindex, follow');
    });
  });
});
