/**
 * App Version Tracking & Cache Management
 * Fase 5 — App Update Lifecycle
 *
 * Provides three capabilities:
 * 1. Version polling — periodically fetches /version.json and compares
 *    against the locally stored version to detect new deploys.
 * 2. Version storage — persists the current build version in localStorage
 *    so the comparison survives page reloads.
 * 3. Nuclear cache clear — wipes all Cache Storage entries, unregisters
 *    every Service Worker, clears localStorage/sessionStorage (preserving
 *    Supabase auth tokens), and hard-reloads the page.
 *
 * Events dispatched on `window`:
 * - 'version-update-available' (CustomEvent)
 *     detail: { version: string; previousVersion: string }
 *     Fired when server version ≠ local version.
 *
 * Works alongside pwa-register.ts which handles the Service Worker
 * lifecycle side of the update flow.
 */

const VERSION_URL = '/version.json';
const VERSION_STORAGE_KEY = 'satset_app_version';
const POLL_INTERVAL_MS = 30_000; // 30 seconds

let pollingTimer: ReturnType<typeof setInterval> | null = null;

// ─── Types ──────────────────────────────────────────────────────

interface VersionPayload {
  version: string;
  buildTime: string;
}

// ─── Version Fetch ──────────────────────────────────────────────

/**
 * Fetch the current server version from /version.json.
 * Returns null on network error or if the file doesn't exist (dev mode).
 */
export async function fetchServerVersion(): Promise<string | null> {
  try {
    const resp = await fetch(VERSION_URL, {
      cache: 'no-store',
      headers: { 'cache-control': 'no-cache' },
    });
    if (!resp.ok) return null;
    const data: VersionPayload = await resp.json();
    return data.version ?? null;
  } catch {
    return null;
  }
}

// ─── Local Version Storage ──────────────────────────────────────

/** Read the locally stored app version. */
export function getLocalVersion(): string | null {
  try {
    return localStorage.getItem(VERSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

/** Persist a version string to localStorage. */
export function setLocalVersion(version: string): void {
  try {
    localStorage.setItem(VERSION_STORAGE_KEY, version);
  } catch {
    // localStorage unavailable (private browsing, storage full) — ignore.
  }
}

// ─── Version Polling ────────────────────────────────────────────

/**
 * Start polling /version.json at a fixed interval.
 *
 * When a version mismatch is detected (server ≠ local), dispatches
 * a 'version-update-available' CustomEvent on `window` with the new
 * and previous version strings in `event.detail`.
 *
 * On first run (no local version stored yet), it seeds the local
 * version without dispatching an event — this avoids a false
 * "update available" notification on the very first visit.
 *
 * Safe to call multiple times; subsequent calls are no-ops.
 */
export function startVersionPolling(): void {
  if (pollingTimer) return; // already running

  const check = async () => {
    // Skip if offline — no point making a network request.
    if (!navigator.onLine) return;

    const serverVersion = await fetchServerVersion();
    if (!serverVersion) return;

    const localVersion = getLocalVersion();

    if (!localVersion) {
      // First visit — seed local version, no notification.
      setLocalVersion(serverVersion);
      return;
    }

    if (localVersion !== serverVersion) {
      window.dispatchEvent(
        new CustomEvent('version-update-available', {
          detail: { version: serverVersion, previousVersion: localVersion },
        }),
      );
    }
  };

  // Initial check after a short delay (let the app boot first).
  setTimeout(check, 5_000);

  // Then poll at regular intervals.
  pollingTimer = setInterval(check, POLL_INTERVAL_MS);
}

/**
 * Stop version polling.
 * Call this on logout or when the tab is hidden to save resources.
 */
export function stopVersionPolling(): void {
  if (pollingTimer) {
    clearInterval(pollingTimer);
    pollingTimer = null;
  }
}

// ─── Nuclear Cache Clear ────────────────────────────────────────

/**
 * Full "nuclear" cache clear — the last-resort recovery option.
 *
 * Steps:
 * 1. Delete every entry in Cache Storage.
 * 2. Unregister all Service Workers.
 * 3. Clear localStorage & sessionStorage, **preserving** Supabase
 *    auth tokens (keys starting with 'sb-') so the user stays
 *    logged in after the reload.
 * 4. Hard-reload the page.
 *
 * This is the handler behind the "Force Update" button in Settings.
 */
export async function clearAllCachesAndReload(): Promise<void> {
  try {
    // 1. Delete all Cache Storage entries.
    if ('caches' in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map((name) => caches.delete(name)));
    }

    // 2. Unregister all Service Workers.
    if ('serviceWorker' in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister()));
    }

    // 3. Clear storage — preserve Supabase auth to avoid forced logout.
    const authKeys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('sb-') || key === 'satset-session' || key.startsWith('satset-'))) {
        authKeys.push(key);
      }
    }
    const authBackup = authKeys.map((k) => [k, localStorage.getItem(k)!]);

    localStorage.clear();
    sessionStorage.clear();

    // Restore auth tokens.
    for (const [key, value] of authBackup) {
      localStorage.setItem(key, value);
    }

    // 4. Hard reload — bypass browser cache.
    window.location.reload();
  } catch (error) {
    console.log("[ERROR]",'[AppVersion] clearAllCachesAndReload failed:', error);
    // Even if something fails, attempt the reload anyway.
    window.location.reload();
  }
}
