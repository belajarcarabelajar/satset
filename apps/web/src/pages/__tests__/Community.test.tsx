import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Community from '../Community';
import { MemoryRouter } from 'react-router';
import * as authHook from '@/hooks/useSupabaseAuth';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import { supabase } from '@/integrations/supabase/client';
import { E2eeContext, type E2eeValue } from '@/hooks/useE2ee';
import { generateDek, encryptV3 } from '@/lib/e2ee/keys';
import { resetChallengeCharactersMemo } from '@/lib/challengeCharacters';
import { setCachedDecryption, removeCachedDecryption } from '@/hooks/useNotesFetcher';

const unlockedE2ee: E2eeValue = {
  status: 'ready',
  dek: null,
  keyId: null,
  loadError: null,
  migration: null,
  setup: vi.fn(),
  unlock: vi.fn(),
  recover: vi.fn(),
  changePassphrase: vi.fn(),
  retry: vi.fn(),
};

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Mock the auth hook
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

// Mock the toast hook
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Setup dynamic chainable mock for Supabase
let mockProfilesData: unknown = { avatar_url: 'http://avatar.url' };
let mockUserStatsData: unknown[] = [];
let mockAchievementsData: unknown[] = [];
let mockUserAchievementsData: unknown[] = [];
let mockWeeklyChallengesData: unknown[] = [];
let mockNotesData: unknown[] = [];

// A mapping of tables to their mock data
const tableMockData: Record<string, () => unknown> = {
  profiles: () => mockProfilesData,
  user_stats: () => mockUserStatsData,
  achievements: () => mockAchievementsData,
  user_achievements: () => mockUserAchievementsData,
  weekly_challenges: () => mockWeeklyChallengesData,
  notes: () => mockNotesData,
};

// Every select projection per table, so a test can count content downloads.
const selectCalls: { table: string; projection: unknown }[] = [];

// Id list length of every `.in()` call, to check the gateway's bound parameter budget.
const inCallSizes: number[] = [];
// The gateway clamps every page to 500 rows (server/policy/sql.ts).
const SERVER_MAX_LIMIT = 500;

const createMockChain = (tableName: string) => {
  let isCountQuery = false;
  let isSingleQuery = false;
  let window: [number, number] = [0, SERVER_MAX_LIMIT - 1];
  let idFilter: Set<unknown> | null = null;
  const chain = {
    select: vi.fn().mockImplementation((projection, options) => {
      selectCalls.push({ table: tableName, projection });
      if (projection && typeof projection === 'object' && (projection as Record<string, unknown>).count === 'exact') {
        isCountQuery = true;
      }
      if (options?.count === 'exact') {
        isCountQuery = true;
      }
      return chain;
    }),
    eq: vi.fn().mockImplementation(() => chain),
    single: vi.fn().mockImplementation(() => {
      isSingleQuery = true;
      return chain;
    }),
    order: vi.fn().mockImplementation(() => chain),
    limit: vi.fn().mockImplementation((n: number) => {
      window = [0, Math.min(n, SERVER_MAX_LIMIT) - 1];
      return chain;
    }),
    range: vi.fn().mockImplementation((from: number, to: number) => {
      window = [from, Math.min(to, from + SERVER_MAX_LIMIT - 1)];
      return chain;
    }),
    or: vi.fn().mockImplementation(() => chain),
    in: vi.fn().mockImplementation((_col: string, ids: unknown[]) => {
      inCallSizes.push(ids.length);
      idFilter = new Set(ids);
      return chain;
    }),
    gte: vi.fn().mockImplementation(() => chain),
    lte: vi.fn().mockImplementation(() => chain),
    then: (onfulfilled?: (value: unknown) => unknown) => {
      let rawData = tableMockData[tableName]?.() ?? [];
      if (Array.isArray(rawData) && !isCountQuery) {
        const filter = idFilter;
        if (filter) rawData = rawData.filter((r) => filter.has((r as { id?: unknown }).id));
        rawData = rawData.slice(window[0], window[1] + 1);
      }
      let data = rawData;
      let error = null;

      if (isSingleQuery) {
        if (Array.isArray(rawData)) {
          if (rawData.length > 0) {
            data = rawData[0];
          } else {
            data = null;
            error = { message: "No rows found" };
          }
        }
      }

      const resolveValue = {
        data: isCountQuery ? null : data,
        error,
        count: isCountQuery ? (Array.isArray(rawData) ? rawData.length : 0) : null,
      };
      return Promise.resolve(resolveValue).then(onfulfilled);
    }
  };
  return chain;
};

const mockChannel = {
  on: vi.fn().mockReturnThis(),
  subscribe: vi.fn().mockReturnThis(),
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn((tableName) => createMockChain(tableName)),
    channel: vi.fn(() => mockChannel),
    removeChannel: vi.fn(),
    rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

vi.mock('@/api/communityApi', () => ({
  communityApi: {
    checkMyAchievements: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
}));

// Avoid IntersectionObserver errors in tests
window.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})) as unknown as typeof IntersectionObserver;

window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

// Helper to create mock user stats
const createMockUserStats = (overrides = {}) => ({
  user_id: 'user-123',
  display_name: 'Iwan Kurniawan',
  avatar_url: null,
  total_notes: 15,
  total_characters: 2500,
  total_words: 500,
  total_xp: 2700, // Level 11 based on levelUtils calculation
  current_level: 11,
  streak_days: 7,
  longest_streak: 10,
  last_active_at: new Date().toISOString(),
  ...overrides,
});

describe('Community Leaderboard Page - Comprehensive Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    // Default auth state (Authenticated)
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com', user_metadata: {} },
      isLoading: false,
      session: { user: { id: 'user-123' } },
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);

    // Setup default mock responses
    mockProfilesData = { avatar_url: 'http://avatar.url' };
    mockUserStatsData = [
      createMockUserStats({ user_id: 'user-1', display_name: 'Hero 1', total_xp: 5000 }),
      createMockUserStats({ user_id: 'user-2', display_name: 'Hero 2', total_xp: 4000 }),
      createMockUserStats({ user_id: 'user-3', display_name: 'Hero 3', total_xp: 3000 }),
      createMockUserStats({ user_id: 'user-123', display_name: 'Iwan Kurniawan', total_xp: 2700 }), // Rank 4
    ];
    mockAchievementsData = [
      { id: 'ach-1', slug: 'notes_5', title: 'Pencatat Cepat', description: 'Tulis 5 catatan', icon_name: '🏆', category: 'milestone', threshold: 5, xp_reward: 50, rarity: 'common' },
      { id: 'ach-2', slug: 'streak_7', title: 'Consistency King', description: 'Streak menulis 7 hari', icon_name: '🔥', category: 'streak', threshold: 7, xp_reward: 100, rarity: 'rare' },
    ];
    mockUserAchievementsData = [
      { achievement_id: 'ach-1', unlocked_at: new Date().toISOString() },
    ];
    mockWeeklyChallengesData = [
      { id: 'chal-1', title: 'Tantangan Mingguan', description: 'Tulis 10 catatan baru', target_type: 'notes_count', target_value: 10, xp_reward: 150, is_active: true, ends_at: new Date(Date.now() + 86400000).toISOString() },
    ];
    mockNotesData = [];
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderCommunity = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <Community />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should redirect unauthenticated users back to /auth', () => {
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: null,
      isLoading: false,
      session: null,
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);

    renderCommunity();
    expect(mockNavigate).toHaveBeenCalledWith('/auth', { replace: true });
  });

  it('should render loading states initially and then loaded UI', async () => {
    renderCommunity();

    // Verify loading skeletons are initially displayed
    expect(screen.getByText('Memuat leaderboard...')).toBeInTheDocument();

    // Verify data loaded
    await waitFor(() => {
      expect(screen.getAllByText('Iwan Kurniawan')[0]).toBeInTheDocument();
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });
  });

  it('should render the Mini Profile Card with correct user metrics', async () => {
    renderCommunity();

    await waitFor(() => {
      expect(screen.getAllByText('Iwan Kurniawan')[0]).toBeInTheDocument();
      // Level should be 11 (computed from total_xp = 2700)
      expect(screen.getByText('Level 11')).toBeInTheDocument();
      // Streak details
      expect(screen.getByText('7 hari streak')).toBeInTheDocument();
      // Rank Title
      expect(screen.getByText('📖 Pengarang Handal')).toBeInTheDocument();
      // XP value format
      expect(screen.getByText(/2[.,]700\s*XP/)).toBeInTheDocument();
    });
  });

  it('should support Leaderboard Tab category filtering, podium top 3, rank 4+ Kamu highlight, and empty fallbacks', async () => {
    renderCommunity();

    await waitFor(() => {
      expect(screen.getByText('Hero 1')).toBeInTheDocument();
    });

    // Check podium top 3 rendering
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();

    // Check rank 4+ list contains Iwan Kurniawan with highlight "Kamu"
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('Kamu')).toBeInTheDocument();

    // Change category filter to "Catatan" (total_notes)
    const catatanFilter = screen.getByRole('button', { name: /catatan/i });
    fireEvent.click(catatanFilter);

    // Verify filter updates category and re-fetches
    await waitFor(() => {
      expect(catatanFilter).toHaveClass('bg-primary');
    });

    // Verify empty state fallback
    mockUserStatsData = [];
    renderCommunity();

    await waitFor(() => {
      expect(screen.getByText('Belum ada data leaderboard')).toBeInTheDocument();
    });
  });

  it('should render Achievements Tab with locked/unlocked states and triggers a success toast for newly unlocked achievements', async () => {
    const renderResult1 = renderCommunity();

    // Wait for initial load
    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });

    // Switch to Achievements Tab
    const achTabButton = screen.getByRole('tab', { name: /achievements/i });
    fireEvent.pointerDown(achTabButton);
    fireEvent.mouseDown(achTabButton);
    fireEvent.click(achTabButton);

    // Wait for achievements loading to complete and content to render
    await waitFor(() => {
      expect(screen.getByText('Achievements Unlocked')).toBeInTheDocument();
    });

    // One unlocked achievement (ach-1) out of two total achievements (ach-1, ach-2)
    expect(screen.getByText('1')).toBeInTheDocument();

    // ach-1 is unlocked: displays reward (+50 XP) and a checkmark
    expect(screen.getByText('Pencatat Cepat')).toBeInTheDocument();
    expect(screen.getByText('+50 XP')).toBeInTheDocument();

    // ach-2 is locked: displays "Locked" and threshold progress
    expect(screen.getByText('Consistency King')).toBeInTheDocument();
    expect(screen.getByText('Locked')).toBeInTheDocument();

    // Mock newly unlocked achievements triggering toast
    // If ach-2 becomes unlocked on a subsequent load, it triggers the toast.
    mockUserAchievementsData = [
      { achievement_id: 'ach-1', unlocked_at: new Date().toISOString() },
      { achievement_id: 'ach-2', unlocked_at: new Date().toISOString() },
    ];

    // Trigger another render to simulate the realtime achievement update
    renderResult1.unmount();
    renderCommunity();

    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({
        title: '🎉 Achievement Unlocked!',
        description: expect.stringContaining('Consistency King'),
      }));
    });
  });

  it('should render the Weekly Challenges Tab with challenge cards, progress bars, and completed indicators', async () => {
    // Challenge starts with 50% progress (5/10 notes)
    mockWeeklyChallengesData = [
      { id: 'chal-1', title: 'Tantangan Mingguan', description: 'Tulis 10 catatan baru', target_type: 'notes_count', target_value: 10, xp_reward: 150, is_active: true, ends_at: new Date(Date.now() + 86400000).toISOString() },
    ];
    mockNotesData = Array.from({ length: 5 }, () => ({ created_at: new Date().toISOString() }));

    const renderResult = renderCommunity();

    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });

    // Click Challenges Tab
    const chalTabButton = screen.getByRole('tab', { name: /challenges/i });
    fireEvent.pointerDown(chalTabButton);
    fireEvent.mouseDown(chalTabButton);
    fireEvent.click(chalTabButton);

    await waitFor(() => {
      expect(screen.getByText('Tantangan Minggu Ini')).toBeInTheDocument();
    });

    expect(screen.getByText('Tantangan Mingguan')).toBeInTheDocument();
    // Progress calculation check: 5 / 10
    expect(screen.getByText('5 / 10')).toBeInTheDocument();

    // Test a completed challenge state
    mockNotesData = Array.from({ length: 12 }, () => ({ created_at: new Date().toISOString() }));
    renderResult.unmount();
    renderCommunity();

    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });

    const chalTabBtn2 = screen.getByRole('tab', { name: /challenges/i });
    fireEvent.pointerDown(chalTabBtn2);
    fireEvent.mouseDown(chalTabBtn2);
    fireEvent.click(chalTabBtn2);

    await waitFor(() => {
      expect(screen.getByText('✅ Tantangan Mingguan')).toBeInTheDocument();
    });
  });

  it('should render the Progress Tab with total statistics grids, Level/XP progress tracking, and 90-day activity heatmap', async () => {
    // Heatmap data points (simulate writing on one day)
    mockNotesData = [{ created_at: new Date().toISOString() }];

    renderCommunity();

    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });

    // Click Progress Tab
    const progressTabButton = screen.getByRole('tab', { name: /progress/i });
    fireEvent.pointerDown(progressTabButton);
    fireEvent.mouseDown(progressTabButton);
    fireEvent.click(progressTabButton);

    await waitFor(() => {
      expect(screen.getByText('Aktivitas Menulis (90 Hari)')).toBeInTheDocument();
    });

    // Stats grid displays correct counters
    expect(screen.getByText('15')).toBeInTheDocument(); // total notes
    expect(screen.getByText('2.5K')).toBeInTheDocument(); // total characters
    expect(screen.getByText('7')).toBeInTheDocument(); // streak days
    expect(screen.getByText('10')).toBeInTheDocument(); // longest streak

    // Gamification breakdown
    expect(screen.getByText('Cara Mendapatkan XP')).toBeInTheDocument();
    expect(screen.getByText('Buat catatan baru')).toBeInTheDocument();
  });

  it('should subscribe to Postgres realtime channel on mount and unsubscribe on unmount', async () => {
    const { unmount } = renderCommunity();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Leaderboard', level: 1 })).toBeInTheDocument();
    });

    // Check that channel was subscribed
    expect(supabase.channel).toHaveBeenCalledWith('community_updates');
    expect(mockChannel.on).toHaveBeenCalled();
    expect(mockChannel.subscribe).toHaveBeenCalled();

    // Unmount and verify cleanup
    unmount();
    expect(supabase.removeChannel).toHaveBeenCalledWith(mockChannel);
  });

  it('should configure Helmet SEO and tag structures correctly', async () => {
    renderCommunity();

    await vi.waitFor(() => {
      expect(document.title).toBe('Leaderboard - Satset Note-taking');
    });
  });
});

describe('characters_count challenge progress', () => {
  let dek: CryptoKey;

  beforeEach(async () => {
    vi.clearAllMocks();
    selectCalls.length = 0;
    inCallSizes.length = 0;
    resetChallengeCharactersMemo();
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com', user_metadata: {} },
      isLoading: false,
      session: { user: { id: 'user-123' } },
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);
    mockProfilesData = { avatar_url: null };
    mockUserStatsData = [];
    mockAchievementsData = [];
    mockUserAchievementsData = [];
    mockWeeklyChallengesData = [
      { id: 'chal-chars', title: 'Tulis Panjang', description: 'Tulis 500 karakter', target_type: 'characters_count', target_value: 500, xp_reward: 100, is_active: true, ends_at: new Date(Date.now() + 86400000).toISOString() },
    ];
    dek = await generateDek();
    mockNotesData = [
      {
        // A fresh id per test, so the notes list decryption cache cannot answer for it.
        id: crypto.randomUUID(),
        title: await encryptV3('Judul', dek, 'k1'),
        content: await encryptV3('<p>halo dunia</p>', dek, 'k1'),
        encrypted: true,
        created_at: new Date().toISOString(),
        updated_at: '2026-11-10T00:00:00.000Z',
      },
    ];
  });

  const renderWithDek = () =>
    render(
      <HelmetProvider>
        <MemoryRouter>
          <E2eeContext.Provider value={{ ...unlockedE2ee, dek, keyId: 'k1' }}>
            <Community />
          </E2eeContext.Provider>
        </MemoryRouter>
      </HelmetProvider>
    );

  const openChallengesTab = async () => {
    await waitFor(() => {
      expect(screen.queryByText('Memuat leaderboard...')).not.toBeInTheDocument();
    });
    const tab = screen.getByRole('tab', { name: /challenges/i });
    fireEvent.pointerDown(tab);
    fireEvent.mouseDown(tab);
    fireEvent.click(tab);
  };

  const contentSelects = () =>
    selectCalls.filter((c) => c.table === 'notes' && typeof c.projection === 'string' && c.projection.includes('content'));

  it('counts the decrypted plaintext, not the ciphertext', async () => {
    renderWithDek();
    await openChallengesTab();

    // '<p>halo dunia</p>' without tags is 'halo dunia', 10 characters.
    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
  });

  it('does not download note content again when the page mounts a second time', async () => {
    const first = renderWithDek();
    await openChallengesTab();
    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(1);

    first.unmount();
    renderWithDek();
    await openChallengesTab();
    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(1);
  });

  it('reuses a note the notes list already decrypted instead of downloading it', async () => {
    const note = mockNotesData[0] as { id: string };
    setCachedDecryption(note.id, 'Judul', '<p>halo dunia</p>');

    renderWithDek();
    await openChallengesTab();

    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(0);
  });

  it('downloads a note whose cached content was never loaded', async () => {
    const note = mockNotesData[0] as { id: string };
    setCachedDecryption(note.id, 'Judul', '');

    renderWithDek();
    await openChallengesTab();

    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(1);
  });

  it('counts an edited note again after its updated_at changes', async () => {
    const first = renderWithDek();
    await openChallengesTab();
    await waitFor(() => {
      expect(screen.getByText('10 / 500')).toBeInTheDocument();
    });
    first.unmount();

    const note = mockNotesData[0] as { id: string; content: string; updated_at: string };
    note.content = await encryptV3('<p>halo dunia lagi</p>', dek, 'k1');
    note.updated_at = '2026-11-11T00:00:00.000Z';
    removeCachedDecryption(note.id);

    renderWithDek();
    await openChallengesTab();
    // 'halo dunia lagi' is 15 characters.
    await waitFor(() => {
      expect(screen.getByText('15 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(2);
  });

  const plainNotes = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      id: `plain-${i}`,
      title: 'Judul',
      content: 'abc',
      encrypted: false,
      created_at: new Date().toISOString(),
      updated_at: '2026-11-10T00:00:00.000Z',
    }));

  it('counts every note in the window when there are more than one server page of them', async () => {
    mockNotesData = plainNotes(1200);

    renderWithDek();
    await openChallengesTab();

    // 1200 notes of 'abc' are 3600 characters.
    await waitFor(() => {
      expect(screen.getByText('3600 / 500')).toBeInTheDocument();
    });
  });

  it('asks for at most 50 note ids per content request', async () => {
    mockNotesData = plainNotes(120);

    renderWithDek();
    await openChallengesTab();

    await waitFor(() => {
      expect(screen.getByText('360 / 500')).toBeInTheDocument();
    });
    expect(inCallSizes.length).toBeGreaterThan(0);
    expect(Math.max(...inCallSizes)).toBeLessThanOrEqual(50);
  });

  it('downloads a note again after its decryption failed', async () => {
    const otherDek = await generateDek();
    const note = mockNotesData[0] as { content: string };
    note.content = await encryptV3('<p>halo dunia</p>', otherDek, 'k1');

    const first = renderWithDek();
    await openChallengesTab();
    await waitFor(() => {
      expect(screen.getByText('0 / 500')).toBeInTheDocument();
    });
    first.unmount();

    renderWithDek();
    await openChallengesTab();
    await waitFor(() => {
      expect(screen.getByText('0 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(2);
  });

  it('shows no character progress from ciphertext when the DEK is not available', async () => {
    renderCommunity();
    await openChallengesTab();

    await waitFor(() => {
      expect(screen.getByText('0 / 500')).toBeInTheDocument();
    });
    expect(contentSelects()).toHaveLength(0);
  });

  const renderCommunity = () =>
    render(
      <HelmetProvider>
        <MemoryRouter>
          <Community />
        </MemoryRouter>
      </HelmetProvider>
    );
});
