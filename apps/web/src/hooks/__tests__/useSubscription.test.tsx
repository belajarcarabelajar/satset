import { renderHook, waitFor } from '@testing-library/react';
import { useSubscription, getStatusLabel } from '../useSubscription';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as authHook from '@/hooks/useSupabaseAuth';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { supabase } from '@/integrations/supabase/client';

// Mock the auth hook
vi.mock('@/hooks/useSupabaseAuth', () => ({
    useSupabaseAuth: vi.fn(),
}));

// Mock supabase client
vi.mock('@/integrations/supabase/client', () => ({
    supabase: {
        from: vi.fn(() => ({
            select: vi.fn(() => ({
                eq: vi.fn(() => ({
                    in: vi.fn(() => ({
                        order: vi.fn(() => ({
                            limit: vi.fn(() => ({
                                maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null })
                            }))
                        }))
                    }))
                }))
            }))
        })),
        functions: {
            invoke: vi.fn()
        }
    }
}));

const createWrapper = () => {
    const queryClient = new QueryClient({
        defaultOptions: {
            queries: {
                retry: false,
            },
        },
    });
    return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
};

describe('useSubscription Bypass Mechanism', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        localStorage.clear();
        // plan-status names the creator; every other function call answers nothing.
        vi.mocked(supabase.functions.invoke).mockImplementation((async (name: string) =>
            name === 'plan-status'
                ? { data: { tier: 'free', creator: false, creatorTeamIds: [] }, error: null }
                : { data: null, error: null }) as never);
    });

    const planStatusSays = (creator: boolean) =>
        vi.mocked(supabase.functions.invoke).mockImplementation((async (name: string) =>
            name === 'plan-status'
                ? { data: { tier: creator ? 'team' : 'free', creator, creatorTeamIds: [] }, error: null }
                : { data: null, error: null }) as never);

    it('should return team tier and active status when plan-status says the user is the creator', async () => {
        planStatusSays(true);
        vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
            user: { id: 'test-creator-id' } as unknown as ReturnType<typeof authHook.useSupabaseAuth>['user'],
            loading: false,
            session: null as unknown as ReturnType<typeof authHook.useSupabaseAuth>['session'],
            isAdmin: false,
        });

        const { result } = renderHook(() => useSubscription(), {
            wrapper: createWrapper(),
        });

        await waitFor(() => expect(result.current.isCreatorBypass).toBe(true));
        expect(result.current.currentTier).toBe('team');
        expect(result.current.isActive).toBe(true);
        expect(result.current.isPro).toBe(true);
        expect(result.current.isTeam).toBe(true);
    });

    it('should not apply bypass when plan-status says the user is not the creator', async () => {
        planStatusSays(false);
        vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
            user: { id: 'regular-user-id' } as unknown as ReturnType<typeof authHook.useSupabaseAuth>['user'],
            loading: false,
            session: null as unknown as ReturnType<typeof authHook.useSupabaseAuth>['session'],
            isAdmin: false,
        });

        const { result } = renderHook(() => useSubscription(), {
            wrapper: createWrapper(),
        });

        await waitFor(() => expect(supabase.functions.invoke).toHaveBeenCalledWith('plan-status'));
        expect(result.current.isCreatorBypass).toBe(false);
        // Since subscription mock returns null, default tier should be free
        expect(result.current.currentTier).toBe('free');
        expect(result.current.isActive).toBe(false);
    });
});

describe('getStatusLabel', () => {
    it('should return correct label for all subscription statuses', () => {
        expect(getStatusLabel('active')).toBe('Active');
        expect(getStatusLabel('inactive')).toBe('Inactive');
        expect(getStatusLabel('canceled')).toBe('Canceled');
        expect(getStatusLabel('past_due')).toBe('Past Due');
        expect(getStatusLabel('unpaid')).toBe('Unpaid');
        expect(getStatusLabel('trialing')).toBe('Trial');
        expect(getStatusLabel('paused')).toBe('Paused');
        expect(getStatusLabel('scheduled_cancel')).toBe('Scheduled Cancel');
        expect(getStatusLabel('incomplete')).toBe('Incomplete');
        expect(getStatusLabel('expired')).toBe('Expired');
    });

    it('should return "Canceling at period end" for active with cancel_at_period_end', () => {
        expect(getStatusLabel('active', true)).toBe('Canceling at period end');
    });

    it('should return the raw status string for unknown statuses', () => {
        expect(getStatusLabel('unknown_status' as unknown as Parameters<typeof getStatusLabel>[0])).toBe('unknown_status');
    });
});
