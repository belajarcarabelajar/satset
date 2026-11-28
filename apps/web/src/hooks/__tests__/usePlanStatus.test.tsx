import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { usePlanStatus } from '../usePlanStatus';
import * as authHook from '@/hooks/useSupabaseAuth';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { functions: { invoke: vi.fn() } },
}));

type Auth = ReturnType<typeof authHook.useSupabaseAuth>;

function signIn(userId: string | null): void {
  vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
    user: userId ? ({ id: userId } as unknown as Auth['user']) : null,
    loading: false,
    session: null as unknown as Auth['session'],
    isAdmin: false,
  } as Auth);
}

function answer(body: Record<string, unknown>): void {
  vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: body, error: null } as never);
}

function fail(): void {
  vi.mocked(supabase.functions.invoke).mockResolvedValue({ data: null, error: { message: 'Failed to fetch' } } as never);
}

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

const render = () => renderHook(() => usePlanStatus(), { wrapper: wrapper() });

describe('usePlanStatus', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
  });
  afterEach(() => localStorage.clear());

  it('asks plan-status for the signed-in user and caches the answer under that user id', async () => {
    signIn('user-a');
    answer({ tier: 'team', creator: true, creatorTeamIds: ['team-a'] });

    const { result } = render();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toEqual({ creator: true, creatorTeamIds: ['team-a'], tier: 'team', isLoading: false });
    expect(supabase.functions.invoke).toHaveBeenCalledWith('plan-status');
    const cached = JSON.parse(localStorage.getItem('satset-plan-status:user-a') ?? 'null');
    expect(cached).toMatchObject({ tier: 'team', creator: true, creatorTeamIds: ['team-a'] });
    expect(typeof cached.at).toBe('number');
  });

  it('uses the cached answer when the request fails, as when offline', async () => {
    signIn('user-a');
    localStorage.setItem('satset-plan-status:user-a', JSON.stringify({ tier: 'team', creator: true, creatorTeamIds: ['team-a'], at: 1 }));
    fail();

    const { result } = render();

    expect(result.current.creator).toBe(true);
    await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toEqual({ creator: true, creatorTeamIds: ['team-a'], tier: 'team', isLoading: false });
  });

  it('fails closed without a cache when the request fails', async () => {
    signIn('user-a');
    fail();

    const { result } = render();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toEqual({ creator: false, creatorTeamIds: [], tier: null, isLoading: false });
  });

  it("never reads another user's cached answer", async () => {
    localStorage.setItem('satset-plan-status:user-a', JSON.stringify({ tier: 'team', creator: true, creatorTeamIds: ['team-a'], at: 1 }));
    signIn('user-b');
    fail();

    const { result } = render();

    expect(result.current.creator).toBe(false);
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current).toEqual({ creator: false, creatorTeamIds: [], tier: null, isLoading: false });
    expect(localStorage.getItem('satset-plan-status:user-b')).toBeNull();
  });

  it('treats a cached entry from before creatorTeamIds as no creator teams', async () => {
    signIn('user-a');
    // The shape older bundles cached, with a boolean instead of team ids.
    localStorage.setItem('satset-plan-status:user-a', JSON.stringify({ tier: 'team', creator: true, inCreatorTeam: true, at: 1 }));
    fail();

    const { result } = render();

    expect(result.current).toEqual({ creator: true, creatorTeamIds: [], tier: 'team', isLoading: false });
    await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalled());
    expect(result.current.creatorTeamIds).toEqual([]);
  });

  it('ignores an answer whose creatorTeamIds is not a list of ids', async () => {
    signIn('user-a');
    answer({ tier: 'team', creator: false, creatorTeamIds: 'team-a' });

    const { result } = render();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.creatorTeamIds).toEqual([]);
    expect(localStorage.getItem('satset-plan-status:user-a')).toBeNull();
  });

  it('does not call plan-status when signed out', () => {
    signIn(null);

    const { result } = render();

    expect(result.current).toEqual({ creator: false, creatorTeamIds: [], tier: null, isLoading: false });
    expect(supabase.functions.invoke).not.toHaveBeenCalled();
  });

  it('ignores an answer of the wrong shape and keeps creator false', async () => {
    signIn('user-a');
    answer({ tier: 'team', creator: 'yes', creatorTeamIds: [] });

    const { result } = render();

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.creator).toBe(false);
    expect(localStorage.getItem('satset-plan-status:user-a')).toBeNull();
  });
});
