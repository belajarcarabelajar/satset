import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { QueryClient } from '@tanstack/react-query';

/**
 * Global React Query client with offline-friendly defaults.
 *
 * - gcTime (24h): keeps unused query data in memory for a full session,
 *   reducing refetches when users navigate back to previously loaded views.
 * - staleTime (1 min): data is considered fresh for 60s, preventing
 *   redundant network requests on rapid component remounts.
 * - retryDelay: exponential backoff (1s → 2s → 4s, capped at 30s)
 *   to avoid hammering the server during transient outages.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      gcTime: 1000 * 60 * 60 * 24, // 24 hours — survive long browsing sessions
      staleTime: 1000 * 60,          // 1 minute — balance freshness vs. network cost
      refetchOnWindowFocus: false,
      retry: 2,
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    },
  },
});

/**
 * Synchronous localStorage persister for React Query cache.
 * Enables basic offline support by restoring cached queries on page reload.
 * Wrap deserialize in try-catch so corrupted offline cache in localStorage
 * is automatically cleared without crashing app initialization.
 */
/** localStorage key that holds the persisted React Query cache. */
export const OFFLINE_QUERY_CACHE_KEY = "SATSET_OFFLINE_CACHE";

export const persister = createSyncStoragePersister({
  storage: typeof window !== 'undefined' ? window.localStorage : undefined,
  key: OFFLINE_QUERY_CACHE_KEY,
  deserialize: (cachedString: string) => {
    try {
      return JSON.parse(cachedString);
    } catch {
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.removeItem(OFFLINE_QUERY_CACHE_KEY);
        } catch {
          // ignore
        }
      }
      return undefined;
    }
  },
  serialize: (data: unknown) => {
    try {
      return JSON.stringify(data);
    } catch {
      return '';
    }
  },
});
