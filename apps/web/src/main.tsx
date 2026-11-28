/**
 * @file Application entry point.
 *
 * Bootstraps the React application by:
 * 1. Importing `pwaRegister` to register the service worker for offline / PWA support.
 * 2. Importing global styles (`index.css`).
 * 3. Initialising Web Vitals reporting via `setupWebVitals`.
 * 4. Mounting the root `<App />` component into the `#root` DOM element.
 *
 * @see src/App.tsx for the root component with all providers and routing.
 * @see src/lib/pwaRegister.ts for the service worker registration logic.
 * @see src/lib/vitals.ts for the Web Vitals reporting setup.
 */
import '@/lib/pwaRegister';
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { setupWebVitals } from './lib/vitals';

// Handle dynamic import chunk loading failures gracefully (e.g. after a new deployment).
// The controllerchange listener in pwaRegister.ts is the primary defense (it reloads when
// a new SW takes over). These handlers serve as bulletproof fallbacks if the SW hasn't
// been registered yet, the controllerchange event doesn't fire, or a raw dynamic import()
// fails to resolve and bypasses Vite's preload wrapper.
//
// LOOP GUARD: isClearingAndReloading is module-level (resets each page load) and therefore
// cannot prevent cross-reload loops. We pair it with sessionStorage counter (max 2 recovery
// attempts per browser session) so a persistently broken deployment cannot loop forever.
const CHUNK_RECOVERY_KEY = 'chunk_recovery_attempts';
const MAX_CHUNK_RECOVERIES = 2;

let isClearingAndReloading = false;

const handleChunkError = (errorMessage?: string): boolean => {
  // Match dynamic import chunk failures across browsers (Chrome, Firefox, Safari, WebKit)
  const isChunkError = /dynamically imported module|module script failed|failed to load module|ChunkLoadError|Loading chunk/i.test(errorMessage || '');
  if (!isChunkError || isClearingAndReloading) return false;

  // Offline, the failed chunk is a network error, not a stale deploy. Wiping the
  // SW caches now would leave nothing to serve the reload from.
  if (!navigator.onLine) return false;

  // Count how many times we have already attempted recovery in this browser session.
  // If we have already exceeded the limit, bail out so we don't loop forever.
  const attempts = parseInt(sessionStorage.getItem(CHUNK_RECOVERY_KEY) ?? '0', 10);
  if (attempts >= MAX_CHUNK_RECOVERIES) {
    // Too many retries — clear the counter so a genuine future error can retry, but
    // do NOT trigger another reload right now. Let the app attempt to render as-is.
    sessionStorage.removeItem(CHUNK_RECOVERY_KEY);
    return false;
  }

  isClearingAndReloading = true;
  sessionStorage.setItem(CHUNK_RECOVERY_KEY, String(attempts + 1));

  // Evict ALL SW caches, then unregister the old SW before reloading.
  // This ensures the browser fetches fresh HTML (not the stale cached copy)
  // and a new SW re-registers cleanly on the next load.
  const clearAndReload = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
      }
    } catch {
      // Best-effort; reload regardless
    }
    // Strip the cache-buster param from any prior recovery attempt before adding a fresh one,
    // then navigate so the browser requests a completely fresh copy from the origin.
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete('_v');
    currentUrl.searchParams.set('_v', Date.now().toString());
    window.location.replace(currentUrl.toString());
  };
  void clearAndReload();
  return true;
};

// Reset recovery counter only after 10s of stable execution to prevent loop reset on quick reload.
setTimeout(() => {
  sessionStorage.removeItem(CHUNK_RECOVERY_KEY);
}, 10000);

// 1. Safety net for Vite's preload wrapper
window.addEventListener('vite:preloadError', (event: Event) => {
  event.preventDefault();
  handleChunkError('Failed to fetch dynamically imported module');
});

// 2. Catch uncaught script and modulepreload loading errors in the capture phase
window.addEventListener('error', (event: ErrorEvent) => {
  const target = event.target as HTMLElement | null;
  // Handle main JS bundle script & link[rel=modulepreload] load failures
  if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) {
    const src = (target as HTMLScriptElement).src || (target as HTMLLinkElement).href || '';
    if (src && /\/assets\/.*\.js$/i.test(src)) {
      if (handleChunkError('Failed to fetch dynamically imported module')) {
        event.preventDefault();
      }
      return;
    }
    return;
  }

  const handled = handleChunkError(event.message);
  if (handled) {
    event.preventDefault();
  }
}, true);

// 3. Catch unhandled promise rejections from failed dynamic import() promises
window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
  const reason = event.reason;
  const message = reason instanceof Error ? reason.message : String(reason);
  if (handleChunkError(message)) {
    event.preventDefault();
  }
});

setupWebVitals();
createRoot(document.getElementById("root")!).render(<App />);
