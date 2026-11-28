import { useState, useEffect, useMemo } from "react";
import { MOBILE_BREAKPOINT, TABLET_BREAKPOINT } from "@/lib/breakpoints";

/**
 * Multi-breakpoint viewport detection using the `matchMedia` API.
 *
 * Two media-query listeners fire **only** when the viewport crosses a
 * breakpoint boundary, completely eliminating per-pixel resize overhead.
 * The returned object is memoised so consumers that destructure a single
 * field (e.g. `{ isTablet }`) will not re-render when an unrelated
 * breakpoint changes.
 */
export function useViewport() {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches;
  });

  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(`(min-width: ${TABLET_BREAKPOINT}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mobileQuery = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const desktopQuery = window.matchMedia(`(min-width: ${TABLET_BREAKPOINT}px)`);

    // Sync initial values
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time initialization from matchMedia
    setIsMobile(mobileQuery.matches);
    setIsDesktop(desktopQuery.matches);

    const handleMobile = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    const handleDesktop = (e: MediaQueryListEvent) => setIsDesktop(e.matches);

    mobileQuery.addEventListener('change', handleMobile);
    desktopQuery.addEventListener('change', handleDesktop);

    return () => {
      mobileQuery.removeEventListener('change', handleMobile);
      desktopQuery.removeEventListener('change', handleDesktop);
    };
  }, []);

  return useMemo(() => ({
    isMobile,
    isTablet: !isMobile && !isDesktop,
    isDesktop,
  }), [isMobile, isDesktop]);
}
