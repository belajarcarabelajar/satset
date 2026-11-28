/**
 * @file ForceUpdateButton.tsx
 * @description "Nuclear" cache-clear button for Profile Settings.
 *
 * Performs a full recovery:
 * 1. Deletes all Cache Storage entries
 * 2. Unregisters all Service Workers
 * 3. Clears localStorage & sessionStorage (preserves Supabase auth tokens)
 * 4. Hard-reloads the page
 *
 * Use as a last-resort option when the user's app is stuck on a stale
 * version and the graceful SW update path didn't work.
 *
 * Key exports:
 * - `ForceUpdateButton` (default) — self-contained settings button
 *
 * Related modules:
 * - `@/lib/appVersion` — `clearAllCachesAndReload()` implementation
 * - `ProfileMenu` — primary consumer of this button
 *
 * Drop this component into ProfileMenu or any settings panel:
 *
 *   import ForceUpdateButton from '@/components/ForceUpdateButton';
 *   <ForceUpdateButton />
 */

import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { clearAllCachesAndReload } from '@/lib/appVersion';

/**
 * Last-resort "force update" button that clears all caches, unregisters the
 * service worker, wipes local storage (except auth tokens), and performs a
 * hard reload to recover from a stale PWA version.
 */
export default function ForceUpdateButton() {
  const [isClearing, setIsClearing] = useState(false);

  const handleForceUpdate = async () => {
    setIsClearing(true);
    try {
      await clearAllCachesAndReload();
    } catch {
      // clearAllCachesAndReload already handles errors and reloads.
      // This catch is a safety net in case something unexpected happens.
      setIsClearing(false);
    }
  };

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={handleForceUpdate}
      disabled={isClearing}
      className="gap-2 text-xs"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${isClearing ? 'animate-spin' : ''}`} />
      {isClearing ? 'Memperbarui...' : 'Paksa Pembaruan Aplikasi'}
    </Button>
  );
}
