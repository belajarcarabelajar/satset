import { useState, useEffect } from "react";
import { MOBILE_BREAKPOINT } from "@/lib/breakpoints";

/**
 * Detect whether the viewport is mobile-width using the `matchMedia` API.
 *
 * Unlike a `resize` event listener that fires on every pixel of movement,
 * `matchMedia` fires **only** when the media query match state changes
 * (i.e. the viewport crosses the breakpoint), eliminating unnecessary
 * re-renders during continuous resize drags (e.g. split-screen adjustments).
 */
export function useIsMobile() {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);

    // Sync in case the initial SSR value was stale
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time initialization from matchMedia
    setIsMobile(mql.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setIsMobile(e.matches);
    };

    mql.addEventListener('change', handleChange);
    return () => mql.removeEventListener('change', handleChange);
  }, []);

  return isMobile;
}
