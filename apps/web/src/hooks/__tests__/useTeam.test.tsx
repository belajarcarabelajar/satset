import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { useTeam } from '../useTeam';
import { supabase } from '@/api/client';

vi.mock('@/api/client', () => ({
  supabase: { from: vi.fn(), rpc: vi.fn() },
}));

const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

const mockUseSubscription = vi.fn();
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => mockUseSubscription(),
}));

const mockUsePlanStatus = vi.fn();
vi.mock('@/hooks/usePlanStatus', () => ({
  usePlanStatus: () => mockUsePlanStatus(),
}));

const SEATS_FULL = 'All seats are in use. Please purchase more seats to invite additional members.';

// A stand-in for the supabase query builder: every filter call returns the same
// builder, and the result depends only on the table and the terminal call.
function fakeDb({ loadedTeamId, seatsTaken }: { loadedTeamId: string; seatsTaken: number }): void {
  vi.mocked(supabase.from).mockImplementation(((table: string) => {
    let head = false;
    const builder = {
      select: (_cols?: string, opts?: { head?: boolean }) => {
        head = !!opts?.head;
        return builder;
      },
      eq: () => builder,
      maybeSingle: async () =>
        table === 'teams' ? { data: { id: loadedTeamId }, error: null } : { data: null, error: null },
      single: async () => ({ data: { id: loadedTeamId, name: 'Loaded team', owner_id: 'owner-x' }, error: null }),
      then: (resolve: (value: unknown) => unknown) =>
        resolve(head ? { count: seatsTaken, error: null } : { data: [], error: null }),
    };
    return builder;
  }) as never);
  vi.mocked(supabase.rpc).mockImplementation((async (name: string) =>
    name === 'invite_user_to_team' ? { data: true, error: null } : { data: [], error: null }) as never);
}

function inviteCalls() {
  return vi.mocked(supabase.rpc).mock.calls.filter(([name]) => name === 'invite_user_to_team');
}

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
};

async function renderLoaded(loadedTeamId: string) {
  const hook = renderHook(() => useTeam({ purchasedSeats: 1 }), { wrapper: wrapper() });
  await waitFor(() => expect(hook.result.current.team?.id).toBe(loadedTeamId));
  return hook;
}

describe('useTeam inviteMember seat limit', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockUseSupabaseAuth.mockReturnValue({ user: { id: 'user-x' } });
    mockUseSubscription.mockReturnValue({ isCreatorBypass: false, isTeam: false });
  });

  it('treats an invite into a creator team as unlimited even when the loaded team is not a creator team', async () => {
    mockUsePlanStatus.mockReturnValue({ creator: false, creatorTeamIds: ['team-a'], tier: null, isLoading: false });
    fakeDb({ loadedTeamId: 'team-b', seatsTaken: 1 });
    const { result } = await renderLoaded('team-b');

    await expect(result.current.inviteMember({ teamId: 'team-a', email: 'invitee@example.test' })).resolves.toBe(true);
    expect(inviteCalls()).toEqual([
      ['invite_user_to_team', { p_email: 'invitee@example.test', p_team_id: 'team-a', p_role: 'member', p_is_creator: true }],
    ]);
  });

  it('applies the seat limit to an invite into a non-creator team even when the loaded team is a creator team', async () => {
    mockUsePlanStatus.mockReturnValue({ creator: false, creatorTeamIds: ['team-a'], tier: null, isLoading: false });
    fakeDb({ loadedTeamId: 'team-a', seatsTaken: 1 });
    const { result } = await renderLoaded('team-a');

    await expect(result.current.inviteMember({ teamId: 'team-b', email: 'invitee@example.test' })).rejects.toThrow(SEATS_FULL);
    expect(inviteCalls()).toEqual([]);
  });
});
