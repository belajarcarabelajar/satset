import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MOBILE_BREAKPOINT } from '@/lib/breakpoints';

// We need to mock matchMedia before importing the hook
let changeHandler: ((e: MediaQueryListEvent) => void) | null = null;
let currentMatches = false;

const mockAddEventListener = vi.fn((event: string, handler: (e: MediaQueryListEvent) => void) => {
  if (event === 'change') changeHandler = handler;
});
const mockRemoveEventListener = vi.fn(() => {
  changeHandler = null;
});

function setupMatchMedia(matches: boolean) {
  currentMatches = matches;
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn(() => ({
      matches: currentMatches,
      media: `(max-width: ${MOBILE_BREAKPOINT - 1}px)`,
      addEventListener: mockAddEventListener,
      removeEventListener: mockRemoveEventListener,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('useIsMobile', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    changeHandler = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should return true when viewport is below mobile breakpoint', async () => {
    setupMatchMedia(true);
    const { useIsMobile } = await import('../use-mobile');
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
  });

  it('should return false when viewport is at or above mobile breakpoint', async () => {
    setupMatchMedia(false);
    const { useIsMobile } = await import('../use-mobile');
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);
  });

  it('should register a matchMedia change listener on mount', async () => {
    setupMatchMedia(false);
    const { useIsMobile } = await import('../use-mobile');
    renderHook(() => useIsMobile());
    expect(mockAddEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should remove the matchMedia change listener on unmount', async () => {
    setupMatchMedia(false);
    const { useIsMobile } = await import('../use-mobile');
    const { unmount } = renderHook(() => useIsMobile());
    unmount();
    expect(mockRemoveEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should update when matchMedia fires a change event', async () => {
    setupMatchMedia(false);
    const { useIsMobile } = await import('../use-mobile');
    const { result } = renderHook(() => useIsMobile());
    expect(result.current).toBe(false);

    // Simulate crossing the breakpoint
    act(() => {
      if (changeHandler) {
        changeHandler({ matches: true } as MediaQueryListEvent);
      }
    });
    expect(result.current).toBe(true);
  });

  it('should use matchMedia API instead of resize event listener', async () => {
    setupMatchMedia(false);
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
    const { useIsMobile } = await import('../use-mobile');
    renderHook(() => useIsMobile());
    // Ensure no resize listener is attached
    const resizeCalls = addEventListenerSpy.mock.calls.filter(
      ([type]) => type === 'resize'
    );
    expect(resizeCalls).toHaveLength(0);
    addEventListenerSpy.mockRestore();
  });
});
