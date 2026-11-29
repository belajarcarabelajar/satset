import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import App from '@/App';

expect.extend(matchers);

const USER_ID = 'user-1';
const SLOW = { timeout: 30_000 };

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
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'token-1', user: { id: USER_ID, email: 'iwan@example.com' } }),
  );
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
  window.history.pushState({}, '', '/app/integrations');
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  window.history.pushState({}, '', '/');
});

describe('/app/integrations route', () => {
  // Production 2026-11-29: the route sat outside E2eeGate, so the agent card read the
  // default context (no DEK) and stayed locked even after the owner unlocked their notes.
  it(
    'is behind the E2EE gate, so a locked device is asked for the passphrase',
    async () => {
      render(<App />);
      expect(await screen.findByRole('heading', { name: 'Buka kunci catatan' }, SLOW)).toBeInTheDocument();
    },
    60_000,
  );
});

describe('/panduan/agen-ai route', () => {
  it(
    'is public, so a signed-out visitor sees the guide',
    async () => {
      localStorage.clear();
      window.history.pushState({}, '', '/panduan/agen-ai');
      render(<App />);
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Simpan catatan dari agen AI ke Satset' }, SLOW),
      ).toBeInTheDocument();
    },
    60_000,
  );
});
