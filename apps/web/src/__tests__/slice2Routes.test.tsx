import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '@/App';

const SLOW = { timeout: 30_000 };

const USER_ID = 'user-1';

const signIn = () =>
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'token-1', user: { id: USER_ID, email: 'iwan@example.com' } }),
  );

// A user whose notes are already end-to-end encrypted. This device holds no key
// (jsdom has no IndexedDB), so a gated route must ask for the passphrase.
const READY_ROW = {
  user_id: USER_ID,
  wrapped_dek_pass: 'tidak-dipakai',
  pass_salt: btoa('0123456789abcdef'),
  kdf: 'PBKDF2-SHA256',
  kdf_iterations: 600000,
  wrapped_dek_recovery: 'tidak-dipakai',
  key_id: 'key-1',
  migrated_at: '2026-11-09T00:00:00.000Z',
};

beforeEach(() => {
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal('fetch', vi.fn(async () => json([])));
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('/demo route', () => {
  it(
    'sends a signed-out visitor to the sign-up form at /auth?mode=signup',
    async () => {
      window.history.pushState({}, '', '/demo');
      render(<App />);
      await waitFor(() => {
        expect(window.location.pathname).toBe('/auth');
        expect(window.location.search).toBe('?mode=signup');
      }, SLOW);
    },
    60_000,
  );
});

describe('/app/stats and /stats routes', () => {
  it.each(['/app/stats', '/stats'])(
    'send a signed-in user who opens %s to /app/usage',
    async (path) => {
      signIn();
      window.history.pushState({}, '', path);
      render(<App />);
      await waitFor(() => {
        expect(window.location.pathname).toBe('/app/usage');
      }, SLOW);
    },
    60_000,
  );
});

describe('/app/usage route', () => {
  // The Statistik section reads notes, so the page sits behind the gate as /app/stats did.
  it(
    'is behind the E2EE gate, so a locked device is asked for the passphrase',
    async () => {
      signIn();
      const json = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
      vi.stubGlobal(
        'fetch',
        vi.fn(async (_url: string, init?: RequestInit) => {
          const body = JSON.parse(String(init?.body ?? '{}')) as { table?: string; action?: string };
          if (body.table === 'user_keys') return json([READY_ROW]);
          if (body.action === 'rpc') return json({ ok: true });
          return json([]);
        }),
      );
      window.history.pushState({}, '', '/app/usage');
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'Buka kunci catatan' }, SLOW)).toBeTruthy();
    },
    60_000,
  );
});

describe('/app/admin/billing route', () => {
  it(
    'is gone, so a signed-in user who opens it sees the 404 page',
    async () => {
      signIn();
      window.history.pushState({}, '', '/app/admin/billing');
      render(<App />);
      expect(await screen.findByRole('heading', { name: '404' }, SLOW)).toBeTruthy();
    },
    60_000,
  );
});
