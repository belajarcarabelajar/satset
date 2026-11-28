import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

/**
 * @file useBfcacheRestore.ts
 *
 * Handles Back/Forward Cache (bfcache) page restoration.
 *
 * When the browser restores a page from bfcache (back/forward navigation),
 * the `pageshow` event fires with `event.persisted === true`.  At that point:
 *
 * 1. **Stale query data** — React Query cache entries that were fresh when
 *    the page was frozen may now be stale.  We invalidate all queries so the
 *    UI refetches and reflects the latest server state.
 *
 * 2. **Auth session** — The Supabase auto-refresh timer is paused while the
 *    page is frozen.  We explicitly restart it so the session is validated
 *    immediately rather than waiting for the next scheduled tick.
 *
 * The hook attaches a single `pageshow` listener at mount and removes it on
 * unmount — safe to call in the root component tree.
 *
 * @see https://web.dev/bfcache/
 * @see https://developer.mozilla.org/en-US/docs/Web/API/PageTransitionEvent/persisted
 */
export function useBfcacheRestore(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      // Only act when the page is restored from bfcache (not a regular load).
      if (!event.persisted) return;

      // Invalidate all cached queries so components refetch fresh data instead
      // of displaying a potentially stale bfcache snapshot.
      queryClient.invalidateQueries().catch((error: unknown) => {
        if (import.meta.env.DEV) {
          console.debug('[useBfcacheRestore] Failed to invalidate queries on restore:', error);
        }
      });

      // Proactively refresh the session so any access token that expired while
      // the page was frozen in bfcache is renewed before the auto-refresh timer
      // is restarted.  getSession() uses the stored refresh token to renew an
      // expired access token; startAutoRefresh then resumes normal scheduling.
      void supabase.auth
        .getSession()
        .catch((error: unknown) => {
          if (import.meta.env.DEV) {
            console.debug('[useBfcacheRestore] Failed to refresh session on bfcache restore:', error);
          }
        })
        .finally(() => {
          try {
            supabase.auth.startAutoRefresh();
          } catch (error: unknown) {
            if (import.meta.env.DEV) {
              console.debug('[useBfcacheRestore] Failed to restart auth auto-refresh on restore:', error);
            }
          }
        });
    };

    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, [queryClient]);
}
