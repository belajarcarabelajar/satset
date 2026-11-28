import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MOBILE_BREAKPOINT } from '@/lib/breakpoints';

type ChangeHandler = (e: MediaQueryListEvent) => void;

let mobileChangeHandler: ChangeHandler | null = null;
let desktopChangeHandler: ChangeHandler | null = null;

const mockMobileAddListener = vi.fn((event: string, handler: ChangeHandler) => {
  if (event === 'change') mobileChangeHandler = handler;
});
const mockMobileRemoveListener = vi.fn(() => { mobileChangeHandler = null; });
const mockDesktopAddListener = vi.fn((event: string, handler: ChangeHandler) => {
  if (event === 'change') desktopChangeHandler = handler;
});
const mockDesktopRemoveListener = vi.fn(() => { desktopChangeHandler = null; });

function setupMatchMedia(mobileMatches: boolean, desktopMatches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn((query: string) => {
      const isMobileQuery = query === `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;
      return {
        matches: isMobileQuery ? mobileMatches : desktopMatches,
        media: query,
        addEventListener: isMobileQuery ? mockMobileAddListener : mockDesktopAddListener,
        removeEventListener: isMobileQuery ? mockMobileRemoveListener : mockDesktopRemoveListener,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

describe('useViewport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mobileChangeHandler = null;
    desktopChangeHandler = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should detect mobile viewport', async () => {
    setupMatchMedia(true, false);
    const { useViewport } = await import('../use-viewport');
    const { result } = renderHook(() => useViewport());
    expect(result.current).toEqual({ isMobile: true, isTablet: false, isDesktop: false });
  });

  it('should detect tablet viewport', async () => {
    setupMatchMedia(false, false);
    const { useViewport } = await import('../use-viewport');
    const { result } = renderHook(() => useViewport());
    expect(result.current).toEqual({ isMobile: false, isTablet: true, isDesktop: false });
  });

  it('should detect desktop viewport', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    const { result } = renderHook(() => useViewport());
    expect(result.current).toEqual({ isMobile: false, isTablet: false, isDesktop: true });
  });

  it('should register matchMedia change listeners for both breakpoints', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    renderHook(() => useViewport());
    expect(mockMobileAddListener).toHaveBeenCalledWith('change', expect.any(Function));
    expect(mockDesktopAddListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should remove matchMedia change listeners on unmount', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    const { unmount } = renderHook(() => useViewport());
    unmount();
    expect(mockMobileRemoveListener).toHaveBeenCalledWith('change', expect.any(Function));
    expect(mockDesktopRemoveListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should update when mobile breakpoint is crossed', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    const { result } = renderHook(() => useViewport());
    expect(result.current.isMobile).toBe(false);

    act(() => {
      if (mobileChangeHandler) {
        mobileChangeHandler({ matches: true } as MediaQueryListEvent);
      }
    });
    expect(result.current.isMobile).toBe(true);
  });

  it('should update when desktop breakpoint is crossed', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    const { result } = renderHook(() => useViewport());
    expect(result.current.isDesktop).toBe(true);

    act(() => {
      if (desktopChangeHandler) {
        desktopChangeHandler({ matches: false } as MediaQueryListEvent);
      }
    });
    expect(result.current.isDesktop).toBe(false);
    expect(result.current.isTablet).toBe(true);
  });

  it('should use matchMedia API instead of resize event listener', async () => {
    setupMatchMedia(false, true);
    const addEventListenerSpy = vi.spyOn(window, 'addEventListener');
    const { useViewport } = await import('../use-viewport');
    renderHook(() => useViewport());
    const resizeCalls = addEventListenerSpy.mock.calls.filter(
      ([type]) => type === 'resize'
    );
    expect(resizeCalls).toHaveLength(0);
    addEventListenerSpy.mockRestore();
  });

  it('should return a stable object reference when values do not change', async () => {
    setupMatchMedia(false, true);
    const { useViewport } = await import('../use-viewport');
    const { result, rerender } = renderHook(() => useViewport());
    const first = result.current;
    rerender();
    const second = result.current;
    // useMemo should return the same reference when dependencies haven't changed
    expect(first).toBe(second);
  });
});
