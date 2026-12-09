import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import App from '@/App';

const SLOW = { timeout: 30_000 };

const TELEGRAM_INBOX = 'Telegram Inbox: Tangkap Ide Instan Tanpa Buka Aplikasi';
const TELEGRAM_BOT =
  'Buka Potensi Produktivitas dengan Telegram: Ubah Aplikasi Chat Favoritmu Jadi Alat Catatan Andal';
const AES = 'AES-GCM 256-bit: Enkripsi Paling Aman yang Dipakai Internet';
const KEBIASAAN = 'Cara Membangun Kebiasaan Mencatat yang Konsisten';
const E2E = 'Kenapa Catatan Kamu Butuh Enkripsi End-to-End (dan Bagaimana Satset Melakukannya)';
const OBSIDIAN = 'Arsip: Sinkronisasi Satu Arah Satset ke Obsidian';

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn(async () => json([]));
  vi.stubGlobal('fetch', fetchMock);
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

const open = (path: string) => {
  window.history.pushState({}, '', path);
  render(<App />);
};

const blogTables = () =>
  fetchMock.mock.calls
    .map(([, init]) => {
      try {
        return (JSON.parse(String((init as RequestInit | undefined)?.body ?? '{}')) as { table?: string }).table;
      } catch {
        return undefined;
      }
    })
    .filter((t): t is string => typeof t === 'string' && t.startsWith('blog_'));

describe('/blog', () => {
  it(
    'lists the static posts and filters by the two categories',
    async () => {
      open('/blog');
      expect(await screen.findByRole('heading', { name: TELEGRAM_INBOX }, SLOW)).toBeTruthy();
      expect(screen.getByRole('heading', { name: AES })).toBeTruthy();
      expect(screen.getByRole('heading', { name: KEBIASAAN })).toBeTruthy();
      expect(screen.getAllByRole('heading', { level: 3 }).filter((h) => h.closest('a[href^="/blog/"]'))).toHaveLength(11);
      const filter = screen.getByRole('navigation', { name: 'Blog categories' });
      expect(within(filter).getByRole('link', { name: 'Produktivitas' }).getAttribute('href')).toBe('/blog/category/produktivitas');
      expect(within(filter).getByRole('link', { name: 'Technology' }).getAttribute('href')).toBe('/blog/category/technology');
    },
    60_000,
  );

  it(
    'keeps only the posts matching the search text',
    async () => {
      open('/blog');
      await screen.findByRole('heading', { name: AES }, SLOW);
      await userEvent.type(screen.getByRole('searchbox', { name: 'Search blog posts' }), 'telegram');
      await waitFor(() => expect(screen.queryByRole('heading', { name: AES })).toBeNull(), SLOW);
      expect(screen.getByRole('heading', { name: TELEGRAM_INBOX })).toBeTruthy();
      expect(screen.getByRole('heading', { name: TELEGRAM_BOT })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: KEBIASAAN })).toBeNull();
    },
    60_000,
  );

  it(
    'hides a cover image that fails to load',
    async () => {
      open('/blog');
      const cover = await screen.findByAltText(TELEGRAM_INBOX, {}, SLOW);
      fireEvent.error(cover);
      await waitFor(() => expect(screen.queryByAltText(TELEGRAM_INBOX)).toBeNull());
      expect(screen.getByRole('heading', { name: TELEGRAM_INBOX })).toBeTruthy();
    },
    60_000,
  );

  it(
    'reads no blog data over the network',
    async () => {
      open('/blog');
      await screen.findByRole('heading', { name: TELEGRAM_INBOX }, SLOW);
      window.history.pushState({}, '', '/');
      expect(blogTables()).toEqual([]);
    },
    60_000,
  );
});

describe('/blog/:slug', () => {
  it(
    'shows the post title as h1 and a heading from its body',
    async () => {
      open('/blog/satset-telegram-inbox');
      expect(await screen.findByRole('heading', { level: 1, name: TELEGRAM_INBOX }, SLOW)).toBeTruthy();
      expect(screen.getByRole('heading', { level: 2, name: 'Kekuatan Bot Telegram sebagai Asisten Pencatat' })).toBeTruthy();
      expect(blogTables()).toEqual([]);
    },
    60_000,
  );

  it(
    'shows the not-found state for an unknown slug',
    async () => {
      open('/blog/tidak-ada-tulisan-ini');
      expect(await screen.findByRole('heading', { name: 'Post Not Found' }, SLOW)).toBeTruthy();
    },
    60_000,
  );
});

describe('/blog/category/:slug and /blog/tag/:slug', () => {
  it(
    'lists the posts of produktivitas',
    async () => {
      open('/blog/category/produktivitas');
      expect(await screen.findByRole('heading', { level: 1, name: 'Produktivitas' }, SLOW)).toBeTruthy();
      expect(screen.getByRole('heading', { name: TELEGRAM_INBOX })).toBeTruthy();
      expect(screen.queryByRole('heading', { name: E2E })).toBeNull();
    },
    60_000,
  );

  it(
    'lists the technology post',
    async () => {
      open('/blog/category/technology');
      expect(await screen.findByRole('heading', { name: E2E }, SLOW)).toBeTruthy();
      expect(screen.queryByRole('heading', { name: TELEGRAM_INBOX })).toBeNull();
    },
    60_000,
  );

  it(
    'lists the posts tagged obsidian',
    async () => {
      open('/blog/tag/obsidian');
      expect(await screen.findByRole('heading', { name: OBSIDIAN }, SLOW)).toBeTruthy();
      expect(screen.queryByRole('heading', { name: TELEGRAM_INBOX })).toBeNull();
    },
    60_000,
  );
});

describe('old taxonomy URLs', () => {
  it.each([
    ['/blog/category/productivity', '/blog/category/produktivitas'],
    ['/blog/tag/obsididan', '/blog/tag/obsidian'],
  ])(
    'redirect %s to %s',
    async (from, to) => {
      open(from);
      await waitFor(() => expect(window.location.pathname).toBe(to), SLOW);
    },
    60_000,
  );
});

describe('old Obsidian plugin guide URLs', () => {
  // The plugin is archived and its guide page deleted, so old links land on Integrations.
  it.each(['/app/obsidian-sync', '/obsidian-sync'])(
    'send a signed-in user who opens %s to /app/integrations',
    async (path) => {
      localStorage.setItem(
        'satset-session',
        JSON.stringify({ access_token: 'token-1', user: { id: 'user-1', email: 'iwan@example.com' } }),
      );
      open(path);
      await waitFor(() => expect(window.location.pathname).toBe('/app/integrations'), SLOW);
    },
    60_000,
  );

  it(
    'send a signed-out visitor who opens /obsidian-sync to the login page',
    async () => {
      open('/obsidian-sync');
      await waitFor(() => expect(window.location.pathname).toBe('/auth'), SLOW);
      expect(await screen.findByRole('button', { name: 'Lupa Password?' }, SLOW)).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Integrations' })).toBeNull();
    },
    60_000,
  );
});

describe('/app/admin/blog routes', () => {
  it.each(['/app/admin/blog', '/app/admin/blog/new', '/app/admin/blog/edit/abc', '/app/admin/blog/trash'])(
    'are gone, so a signed-in user who opens %s sees the 404 page',
    async (path) => {
      localStorage.setItem(
        'satset-session',
        JSON.stringify({ access_token: 'token-1', user: { id: 'user-1', email: 'iwan@example.com' } }),
      );
      open(path);
      expect(await screen.findByRole('heading', { name: '404' }, SLOW)).toBeTruthy();
    },
    60_000,
  );
});
