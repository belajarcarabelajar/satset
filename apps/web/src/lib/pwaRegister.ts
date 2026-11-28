/**
 * PWA Service Worker registration — CSP-safe, no inline scripts.
 *
 * HOW TO ACTIVATE:
 * Add this single import to the top of src/main.tsx:
 *
 *   import '@/lib/pwaRegister';
 *
 * The module self-executes on import. No further setup required.
 *
 * WHY MANUAL REGISTRATION?
 * The project uses a strict Content-Security-Policy that forbids
 * inline scripts (script-src 'self'). vite-plugin-pwa's default
 * `injectRegister: 'auto'` would inject an inline <script> which
 * the browser would block. Setting `injectRegister: null` in
 * vite.config.ts disables that; this module takes over instead.
 *
 * UPDATE LIFECYCLE (Fase 5):
 * With registerType: 'prompt', the new SW waits in 'installed' state
 * until we explicitly call updateSW(true). This gives us a window to
 * show an update notification to the user before refreshing.
 *
 * Events dispatched on `window`:
 * - 'sw-update-available' → a new SW is installed and waiting
 * - 'sw-offline-ready'    → app is fully cached for offline use
 */

import { registerSW } from 'virtual:pwa-register';

// How often (ms) to check for a new service worker while the tab is open.
// This covers the scenario where a user keeps a tab open for hours/days.
const SW_CHECK_INTERVAL_MS = 60 * 60 * 1000; // 1 hour

const updateSW = registerSW({
  immediate: true,

  /**
   * Called when a new service worker has been installed and is waiting
   * to activate. This is our cue to show the "Update available" notification.
   * (Only fires when registerType is 'prompt'.)
   */
  onNeedRefresh() {
    console.log('[PWA] New version available — waiting for user confirmation');
    window.dispatchEvent(new CustomEvent('sw-update-available'));
  },

  /**
   * Called when the app has been fully precached and is ready for
   * offline use. Useful for showing a one-time "Ready for offline" toast.
   */
  onOfflineReady() {
    console.log('[PWA] App is ready for offline use');
    window.dispatchEvent(new CustomEvent('sw-offline-ready'));
  },

  onRegisteredSW(swUrl: string, registration?: ServiceWorkerRegistration) {
    if (!registration) return;

    // Periodically ping the SW URL to detect updates.
    setInterval(async () => {
      // Skip if an install is already in progress.
      if (registration.installing) return;

      // Skip if the device is offline — pointless network request.
      if ('connection' in navigator && !navigator.onLine) return;

      try {
        const resp = await fetch(swUrl, {
          cache: 'no-store',
          headers: { 'cache-control': 'no-cache' },
        });

        if (resp.ok) {
          await registration.update();
        }
      } catch {
        // Network error — silently skip this cycle.
      }
    }, SW_CHECK_INTERVAL_MS);
  },

  onRegisterError(error: unknown) {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.error('[PWA] Service worker registration failed:', error);
    }
    // If precaching failed (e.g. bad-precaching-response 404), unregister stale SW
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const r of registrations) {
          void r.unregister();
        }
      });
    }
  },
});

/**
 * Apply the pending service worker update.
 *
 * Sends SKIP_WAITING to the new SW, which activates it immediately
 * and then reloads the page so the user gets the new version.
 *
 * This is the function that UpdateNotification's "Update Now" button
 * and the Force Update button in Settings both call.
 */
export function applyServiceWorkerUpdate(): void {
  try {
    sessionStorage.setItem('sw_user_requested_update', 'true');
  } catch {
    // Ignore storage errors
  }
  updateSW(true);
}

// Re-export in case any other module needs to trigger a manual SW update.
export { updateSW };

/**
 * Reload the page when a new Service Worker takes control, but ONLY if
 * requested via user action (applyServiceWorkerUpdate) or if an existing SW was
 * previously controlling the page (to handle new deploys with updated chunk hashes).
 */
if ('serviceWorker' in navigator) {
  let refreshing = false;
  const hadController = Boolean(navigator.serviceWorker.controller);

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    let isUserRequested = false;
    try {
      isUserRequested = sessionStorage.getItem('sw_user_requested_update') === 'true';
    } catch {
      // Fallback
    }

    if (!refreshing && (isUserRequested || hadController)) {
      refreshing = true;
      try {
        sessionStorage.removeItem('sw_user_requested_update');
      } catch {
        // Ignore
      }
      window.location.reload();
    }
  });
}
