import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '@/App';

const SLOW = { timeout: 30_000 };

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
