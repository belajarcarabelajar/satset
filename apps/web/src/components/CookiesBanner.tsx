
/**
 * @file CookiesBanner.tsx
 * @description Fixed bottom-of-screen banner that asks the user to accept or reject
 * non-essential cookies.  The choice is persisted via a browser cookie so the banner
 * is only shown once per browser session.
 *
 * Key exports:
 * - `CookiesBanner` (default) — self-contained banner component
 *
 * Related modules:
 * - `@/utils/cookieHelpers` — `getCookie` / `setCookie` utilities
 * - `/privacy` route — linked from the banner for more details
 */

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';
import { Link } from 'react-router';
import { getCookie, setCookie } from '@/utils/cookieHelpers';

/**
 * Persistent cookie-consent banner shown at the bottom of every page until the
 * user accepts or rejects cookies.
 *
 * State is stored in a `cookies-accepted` browser cookie so the banner does not
 * re-appear after a decision has been made.  Closing the banner (×) is treated
 * the same as rejecting.
 */
const CookiesBanner = () => {
  const [showBanner, setShowBanner] = useState(false);

  useEffect(() => {
    const cookiesAccepted = getCookie('cookies-accepted');
    if (!cookiesAccepted) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time initialization from cookie state
      setShowBanner(true);
    }
  }, []);

  const acceptCookies = () => {
    setCookie('cookies-accepted', 'true');
    setShowBanner(false);
  };

  const rejectCookies = () => {
    setCookie('cookies-accepted', 'false');
    setShowBanner(false);
  };

  if (!showBanner) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-700 shadow-lg z-50 p-4">
      <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex-1">
          <h3 className="font-semibold text-gray-900 dark:text-gray-100 mb-2">
            Kebijakan Cookie
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Kami menggunakan cookie untuk mengingat preferensi Anda di situs ini.
            Cookie ini hanya menyimpan pilihan persetujuan Anda dan tidak mengandung
            data pribadi atau informasi login.
          </p>
          <div className="mt-2 text-xs text-gray-500 dark:text-gray-400">
            <strong>Data yang disimpan:</strong> Preferensi persetujuan cookie.{' '}
            Sesi login dikelola secara aman oleh sistem autentikasi bawaan dan tidak disimpan di cookie.{' '}
            <Link to="/privacy" className="text-blue-600 dark:text-blue-400 hover:underline">
              Baca Privacy Policy
            </Link>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={rejectCookies}
            className="text-sm"
          >
            Tolak
          </Button>
          <Button
            size="sm"
            onClick={acceptCookies}
            className="text-sm"
          >
            Terima
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={rejectCookies}
            className="p-1"
            aria-label="Tutup banner cookie"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default CookiesBanner;
