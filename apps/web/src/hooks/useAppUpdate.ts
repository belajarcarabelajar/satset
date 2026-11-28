/**
 * useAppUpdate — React hook for the App Update Lifecycle (Fase 5).
 *
 * Combines two detection mechanisms:
 * 1. Service Worker update (via 'sw-update-available' CustomEvent from pwa-register.ts)
 * 2. Version polling (via 'version-update-available' CustomEvent from app-version.ts)
 *
 * When either fires, `updateAvailable` flips to `true` and the UI can
 * render an update banner / toast.
 *
 * Exposes:
 * - updateAvailable: boolean  — true when a new deploy has been detected
 * - newVersion: string | null — the server version string (if from polling)
 * - applyUpdate()             — graceful: activate new SW + reload
 * - forceUpdate()             — nuclear: wipe all caches + hard reload
 * - dismissUpdate()           — hide the banner (update still pending)
 */

import { useState, useEffect, useCallback } from 'react';
import { applyServiceWorkerUpdate } from '@/lib/pwaRegister';
import {
  startVersionPolling,
  stopVersionPolling,
  setLocalVersion,
  clearAllCachesAndReload,
  fetchServerVersion,
} from '@/lib/appVersion';

interface UseAppUpdateReturn {
  /** True when either the SW or version polling has detected a new deploy. */
  updateAvailable: boolean;
  /** The new version string (from version.json), or null if only SW triggered. */
  newVersion: string | null;
  /** Apply the update gracefully: activate new SW + reload. */
  applyUpdate: () => void;
  /** Nuclear option: wipe all caches, unregister SW, hard reload. */
  forceUpdate: () => Promise<void>;
  /** Dismiss the notification (hide banner, but update is still pending). */
  dismissUpdate: () => void;
}

/**
 * Grace period (ms) to wait for the SW-based reload before falling
 * back to a plain window.location.reload().
 *
 * When a waiting SW exists, updateSW(true) triggers SKIP_WAITING →
 * controllerchange → reload, which typically takes < 500ms.
 * If the update was detected via version polling (no waiting SW),
 * the SW path silently no-ops and this fallback guarantees the
 * page still reloads.
 */
const SW_RELOAD_GRACE_MS = 1500;

export function useAppUpdate(): UseAppUpdateReturn {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [newVersion, setNewVersion] = useState<string | null>(null);

  useEffect(() => {
    // ── SW update listener ────────────────────────────────────
    const handleSWUpdate = async () => {
      // If triggered by SW, we might not have the new version string yet.
      // Fetch it so we can save it to localStorage when applying the update,
      // preventing the polling mechanism from immediately re-triggering.
      try {
        const version = await fetchServerVersion();
        if (version) {
          setNewVersion(version);
        }
      } catch {
        // Ignore fetch errors; the update will still apply, though 
        // it might re-trigger polling later.
      }
      setUpdateAvailable(true);
    };

    // ── Version polling listener ──────────────────────────────
    const handleVersionUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail as {
        version: string;
        previousVersion: string;
      };
      setNewVersion(detail.version);
      setUpdateAvailable(true);
    };

    window.addEventListener('sw-update-available', handleSWUpdate);
    window.addEventListener('version-update-available', handleVersionUpdate);

    // Start polling /version.json (no-op if already running).
    startVersionPolling();

    return () => {
      window.removeEventListener('sw-update-available', handleSWUpdate);
      window.removeEventListener('version-update-available', handleVersionUpdate);
      stopVersionPolling();
    };
  }, []);

  /**
   * Graceful update: persist version, activate new SW, reload.
   *
   * Two-pronged approach:
   * 1. Try the SW route — if a waiting SW exists, SKIP_WAITING
   *    activates it and the controllerchange listener reloads.
   * 2. Fallback — if no waiting SW (version-polling-only detection),
   *    force a plain reload after a short grace period.
   */
  const applyUpdate = useCallback(() => {
    if (newVersion) {
      setLocalVersion(newVersion);
    }

    // Attempt SW-based activation + reload.
    applyServiceWorkerUpdate();

    // Fallback: guarantee reload even when there's no waiting SW.
    // If the SW path reloads the page first, this timer is discarded.
    setTimeout(() => {
      window.location.reload();
    }, SW_RELOAD_GRACE_MS);
  }, [newVersion]);

  /** Nuclear update: wipe everything and hard reload. */
  const forceUpdate = useCallback(async () => {
    await clearAllCachesAndReload();
  }, []);

  /** Just hide the banner — the update will apply on next full reload. */
  const dismissUpdate = useCallback(() => {
    setUpdateAvailable(false);
  }, []);

  return {
    updateAvailable,
    newVersion,
    applyUpdate,
    forceUpdate,
    dismissUpdate,
  };
}
