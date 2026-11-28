import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSupabaseAuth } from '../useSupabaseAuth';

// Use vi.hoisted so mock variables are available when vi.mock factories are
// called (factories are hoisted to the top of the file by Vitest).
const {
  mockGetSession,
  mockOnAuthStateChange,
  mockStartAutoRefresh,
  mockStopAutoRefresh,
} = vi.hoisted(() => ({
  mockGetSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
  mockOnAuthStateChange: vi.fn().mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  }),
  mockStartAutoRefresh: vi.fn(),
  mockStopAutoRefresh: vi.fn(),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
      onAuthStateChange: mockOnAuthStateChange,
      startAutoRefresh: mockStartAutoRefresh,
      stopAutoRefresh: mockStopAutoRefresh,
    },
  },
}));

/** Flush all pending microtasks so async promise chains resolve. */
async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

function fireVisibilityChange(state: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', {
    writable: true,
    value: state,
  });
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('useSupabaseAuth — visibility change session handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset visibilityState to visible as the default
    Object.defineProperty(document, 'visibilityState', {
      writable: true,
      value: 'visible',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should call getSession when the tab becomes visible', async () => {
    renderHook(() => useSupabaseAuth());
    vi.clearAllMocks(); // ignore calls from initial mount

    fireVisibilityChange('visible');
    await flushPromises();

    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it('should call startAutoRefresh after getSession when the tab becomes visible', async () => {
    renderHook(() => useSupabaseAuth());
    vi.clearAllMocks();

    fireVisibilityChange('visible');
    await flushPromises();

    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(1);
  });

  it('should refresh session before restarting auto-refresh on tab visible', async () => {
    const callOrder: string[] = [];
    mockGetSession.mockImplementation(() => {
      callOrder.push('getSession');
      return Promise.resolve({ data: { session: null }, error: null });
    });
    mockStartAutoRefresh.mockImplementation(() => {
      callOrder.push('startAutoRefresh');
    });

    renderHook(() => useSupabaseAuth());
    vi.clearAllMocks();
    callOrder.length = 0;

    fireVisibilityChange('visible');
    await flushPromises();

    expect(callOrder).toEqual(['getSession', 'startAutoRefresh']);
  });

  it('should call stopAutoRefresh when the tab becomes hidden', () => {
    renderHook(() => useSupabaseAuth());
    vi.clearAllMocks();

    fireVisibilityChange('hidden');

    expect(mockStopAutoRefresh).toHaveBeenCalledTimes(1);
  });

  it('should NOT call getSession when the tab becomes hidden', () => {
    renderHook(() => useSupabaseAuth());
    vi.clearAllMocks();

    fireVisibilityChange('hidden');

    expect(mockGetSession).not.toHaveBeenCalled();
  });

  it('should remove the visibilitychange listener on unmount', () => {
    const removeEventListenerSpy = vi.spyOn(document, 'removeEventListener');

    const { unmount } = renderHook(() => useSupabaseAuth());
    unmount();

    const removedVisibility = removeEventListenerSpy.mock.calls.some(
      ([type]) => type === 'visibilitychange'
    );
    expect(removedVisibility).toBe(true);
  });
});
