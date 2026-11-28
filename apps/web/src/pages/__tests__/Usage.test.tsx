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
const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

const mockUseSubscription = vi.fn();
vi.mock('@/hooks/useSubscription', async () => {
  const actual = await vi.importActual('@/hooks/useSubscription');
  return {
    ...actual,
    useSubscription: () => mockUseSubscription(),
  };
});

// Mock Supabase client
let mockUserUsageData: Record<string, unknown>[] = [];
let mockNotesCount: number = 0;
let mockFetchUsageError: unknown = null;
let mockFetchNotesError: unknown = null;

const mockEq = vi.fn();
const mockSelect = vi.fn();

const mockFrom = vi.fn((table: string) => {
  const chain = {
    select: vi.fn((fields: string, options?: unknown) => {
      mockSelect(table, fields, options);
      return chain;
    }),
    eq: vi.fn((field: string, val: unknown) => {
      mockEq(table, field, val);
      if (table === 'user_usage') {
        return Promise.resolve({
          data: mockFetchUsageError ? null : mockUserUsageData,
          error: mockFetchUsageError
        });
      } else if (table === 'notes') {
        return Promise.resolve({
          count: mockFetchNotesError ? null : mockNotesCount,
          error: mockFetchNotesError
        });
      }
      return Promise.resolve({ data: null, error: null });
    })
  };
  return chain;
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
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
    mockUseSupabaseAuth.mockReturnValue({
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
    mockUseSupabaseAuth.mockReturnValue({
      user: null,
      isLoading: true,
    });
    const { unmount } = renderUsage();
    expect(screen.getByText(/Loading.../i)).toBeInTheDocument();
    unmount();

    // Case 2: Subscription is loading
    mockUseSupabaseAuth.mockReturnValue({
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
    mockUseSupabaseAuth.mockReturnValue({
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
    expect(screen.getByText('20 / 50')).toBeInTheDocument();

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

    // Wait for initial fetch to finish and isLoading to become false
    await waitFor(() => {
      expect(mockFrom).toHaveBeenCalledTimes(2);
    });

    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    expect(refreshBtn).toBeInTheDocument();

    // Click refresh
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      // It should trigger supabase fetches again
      expect(mockFrom).toHaveBeenCalledTimes(4); // 2 initially + 2 on refresh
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
