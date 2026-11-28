/**
 * backgroundSync.ts
 *
 * Progressive enhancement for the Service Worker Background Sync API.
 *
 * When the user makes an offline write (create/update/delete), this module
 * attempts to register a 'satset-sync' tag with the active service worker.
 * If the browser supports Background Sync (Chrome, Edge), the SW will fire
 * a 'sync' event when connectivity returns — even if the tab was closed.
 *
 * CURRENT STATE:
 * vite-plugin-pwa uses `generateSW` mode, which doesn't allow custom event
 * handlers in the service worker. The sync tag registration is safe (no-op
 * if the SW ignores it), and will fully activate when we migrate to
 * `injectManifest` mode in a future phase.
 *
 * FALLBACK:
 * The useOfflineSync hook handles the browser 'online' event to flush the
 * queue when the tab is open. This module adds an extra layer for the
 * tab-closed scenario (progressive enhancement).
 */

/** The one-shot sync tag used across the app and (future) service worker. */
export const SYNC_TAG = 'satset-sync';

/** Periodic sync tag — for browsers that support Periodic Background Sync. */
export const PERIODIC_SYNC_TAG = 'satset-periodic-sync';

/**
 * Try to register a one-shot Background Sync with the active SW.
 *
 * Returns `true` if registration succeeded, `false` if the API
 * is not available or the SW is not ready.
 *
 * Safe to call from any context — never throws.
 */
export async function requestBackgroundSync(): Promise<boolean> {
  try {
    if (!('serviceWorker' in navigator)) return false;

    const registration = await navigator.serviceWorker.ready;

    // Background Sync API availability check
    if (!('sync' in registration)) return false;

    await (registration as ServiceWorkerRegistration & {
      sync: { register: (tag: string) => Promise<void> };
    }).sync.register(SYNC_TAG);

    if (import.meta.env.DEV) {
       
      console.log('[BackgroundSync] Registered sync tag:', SYNC_TAG);
    }

    return true;
  } catch {
    // DOMException: not allowed, or API not available — safe to ignore
    return false;
  }
}

/**
 * Try to register a Periodic Background Sync (if supported).
 *
 * This allows the SW to periodically pull fresh data from the server
 * even when no tab is open. Currently supported in Chrome and Edge.
 *
 * The browser enforces a minimum interval based on site engagement
 * (usually 12+ hours for infrequent sites).
 *
 * @param minIntervalMs - Minimum interval between sync events (default: 12 hours)
 */
export async function requestPeriodicSync(
  minIntervalMs: number = 12 * 60 * 60 * 1000
): Promise<boolean> {
  try {
    if (!('serviceWorker' in navigator)) return false;

    const registration = await navigator.serviceWorker.ready;

    if (!('periodicSync' in registration)) return false;

    // Check permission status first
    const status = await navigator.permissions.query({
      name: 'periodic-background-sync' as PermissionName,
    });

    if (status.state !== 'granted') return false;

    await (registration as ServiceWorkerRegistration & {
      periodicSync: {
        register: (tag: string, opts: { minInterval: number }) => Promise<void>;
      };
    }).periodicSync.register(PERIODIC_SYNC_TAG, {
      minInterval: minIntervalMs,
    });

    if (import.meta.env.DEV) {
       
      console.log('[BackgroundSync] Registered periodic sync:', PERIODIC_SYNC_TAG);
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Check whether the Background Sync API is available in this browser.
 *
 * Useful for conditional UI messages:
 *  - Supported:  "Changes will sync automatically, even if you close the tab."
 *  - Not supported: "Keep this tab open to sync your changes."
 */
export function isBackgroundSyncSupported(): boolean {
  return 'serviceWorker' in navigator && 'SyncManager' in window;
}
