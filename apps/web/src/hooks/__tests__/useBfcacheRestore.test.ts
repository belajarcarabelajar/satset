import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useBfcacheRestore } from '../useBfcacheRestore';

// Use vi.hoisted so mock variables are available when vi.mock factories are
// called (factories are hoisted to the top of the file by Vitest).
const { mockInvalidateQueries, mockStartAutoRefresh, mockGetSession } = vi.hoisted(() => ({
  mockInvalidateQueries: vi.fn().mockResolvedValue(undefined),
  mockStartAutoRefresh: vi.fn(),
  mockGetSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
}));

vi.mock('@tanstack/react-query', () => ({
  useQueryClient: () => ({ invalidateQueries: mockInvalidateQueries }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      startAutoRefresh: mockStartAutoRefresh,
      getSession: mockGetSession,
    },
  },
}));

function firePageShow(persisted: boolean) {
  const event = new Event('pageshow') as PageTransitionEvent;
  Object.defineProperty(event, 'persisted', { value: persisted });
  window.dispatchEvent(event);
}

/** Flush all pending microtasks so that async promise chains resolve. */
async function flushPromises() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('useBfcacheRestore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should invalidate queries when page is restored from bfcache (persisted=true)', () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(true);

    expect(mockInvalidateQueries).toHaveBeenCalledTimes(1);
  });

  it('should refresh the session when page is restored from bfcache (persisted=true)', () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(true);

    expect(mockGetSession).toHaveBeenCalledTimes(1);
  });

  it('should restart auth auto-refresh after session refresh on bfcache restore', async () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(true);
    // startAutoRefresh is called asynchronously after getSession() resolves
    await flushPromises();

    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(1);
  });

  it('should refresh session before restarting auto-refresh on bfcache restore', async () => {
    const callOrder: string[] = [];
    mockGetSession.mockImplementation(() => {
      callOrder.push('getSession');
      return Promise.resolve({ data: { session: null }, error: null });
    });
    mockStartAutoRefresh.mockImplementation(() => {
      callOrder.push('startAutoRefresh');
    });

    renderHook(() => useBfcacheRestore());
    firePageShow(true);
    await flushPromises();

    expect(callOrder).toEqual(['getSession', 'startAutoRefresh']);
  });

  it('should NOT invalidate queries on a regular page load (persisted=false)', () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(false);

    expect(mockInvalidateQueries).not.toHaveBeenCalled();
  });

  it('should NOT call getSession or restart auto-refresh on a regular page load (persisted=false)', async () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(false);
    await flushPromises();

    expect(mockGetSession).not.toHaveBeenCalled();
    expect(mockStartAutoRefresh).not.toHaveBeenCalled();
  });

  it('should remove the pageshow listener on unmount', () => {
    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() => useBfcacheRestore());
    unmount();

    const removedPageshow = removeEventListenerSpy.mock.calls.some(
      ([type]) => type === 'pageshow'
    );
    expect(removedPageshow).toBe(true);
  });

  it('should handle multiple bfcache restores independently', async () => {
    renderHook(() => useBfcacheRestore());

    firePageShow(true);
    firePageShow(false); // regular load — should be ignored
    firePageShow(true);
    await flushPromises();

    expect(mockInvalidateQueries).toHaveBeenCalledTimes(2);
    expect(mockGetSession).toHaveBeenCalledTimes(2);
    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(2);
  });

  it('should still restart auto-refresh even if getSession fails', async () => {
    mockGetSession.mockRejectedValueOnce(new Error('Network error'));

    renderHook(() => useBfcacheRestore());
    firePageShow(true);
    await flushPromises();

    // startAutoRefresh should still be called via the .then() after .catch()
    expect(mockStartAutoRefresh).toHaveBeenCalledTimes(1);
  });
});
