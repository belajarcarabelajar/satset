/**
 * @vitest-environment jsdom
 *
 * Tests for the Cloudflare D1 shim at `../client.ts`.
 *
 * These tests cover the methods BlogService depends on (the public
 * blog page broke silently because the shim was missing them), and
 * the request body the shim now sends to /api/db so the server-side
 * handler can parse it.
 *
 * The shim is the only place we mock `fetch` — every other test in
 * the suite exercises pure functions.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { supabase } from '../client';

const mockStorage: Record<string, string> = {};
const storage = globalThis.localStorage || {
  getItem: (k: string) => mockStorage[k] ?? null,
  setItem: (k: string, v: string) => { mockStorage[k] = v; },
  removeItem: (k: string) => { delete mockStorage[k]; },
  clear: () => { Object.keys(mockStorage).forEach((k) => delete mockStorage[k]); },
};
const originalFetch = globalThis.fetch;
const originalLocalStorage = storage;

interface FetchCall {
  url: string;
  init: RequestInit;
}

let calls: FetchCall[] = [];
let responseFactory: () => Response;

beforeEach(() => {
  calls = [];
  responseFactory = () =>
    new Response(JSON.stringify([{ id: 1, title: 'hello' }]), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'X-Total-Count': '42',
      },
    });
  globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return responseFactory();
  }) as typeof fetch;
  // jsdom provides localStorage, but the shim reads from it directly
  // (via `localStorage.getItem`). We reset to a clean state per test.
  if (originalLocalStorage) {
    originalLocalStorage.removeItem('satset-session');
  }
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function flush<T>(p: PromiseLike<T> | T): Promise<T> {
  return await p;
}

function lastCallBody(): Record<string, unknown> {
  const init = calls[calls.length - 1].init;
  const body = init.body;
  if (typeof body === 'string') return JSON.parse(body);
  return {};
}

describe('shim filter clauses', () => {
  it('encodes a single eq filter as a clause with op "eq"', async () => {
    await flush(supabase.from('notes').eq('id', 'abc'));
    expect(lastCallBody()).toMatchObject({
      table: 'notes',
      action: 'select',
      filters: [{ col: 'id', op: 'eq', val: 'abc' }],
    });
  });

  it('encodes .is(null) for IS NULL filters', async () => {
    await flush(supabase.from('blog_posts').is('deleted_at', null));
    expect(lastCallBody().filters).toEqual([{ col: 'deleted_at', op: 'is', val: null }]);
  });

  it('encodes .lte(date) as a lte clause', async () => {
    await flush(supabase.from('blog_posts').lte('published_at', 'now()'));
    expect(lastCallBody().filters).toEqual([
      { col: 'published_at', op: 'lte', val: 'now()' },
    ]);
  });

  it('encodes .or() as a single or-clause carrying the raw filter string', async () => {
    await flush(
      supabase
        .from('blog_posts')
        .or('title.ilike.%foo%,excerpt.ilike.%foo%'),
    );
    expect(lastCallBody().filters).toEqual([
      { col: '__or__', op: 'or', val: 'title.ilike.%foo%,excerpt.ilike.%foo%' },
    ]);
  });

  it('encodes .ilike() as an ilike clause', async () => {
    await flush(supabase.from('blog_posts').ilike('title', '%satset%'));
    expect(lastCallBody().filters).toEqual([
      { col: 'title', op: 'ilike', val: '%satset%' },
    ]);
  });

  it('encodes .not(col, op, val) as a not-clause with a nested {op, val}', async () => {
    await flush(
      supabase.from('blog_posts').not('slug', 'like', '%test%'),
    );
    expect(lastCallBody().filters).toEqual([
      { col: 'slug', op: 'not', val: { op: 'like', val: '%test%' } },
    ]);
  });

  it('encodes the full BlogService.listPublished filter chain in order', async () => {
    await flush(
      supabase
        .from('blog_posts')
        .select('id, title, slug, published_at', { count: 'exact' })
        .eq('status', 'published')
        .is('deleted_at', null)
        .lte('published_at', '2026-07-17T00:00:00.000Z')
        .order('published_at', { ascending: false })
        .range(0, 11),
    );
    const body = lastCallBody();
    expect(body.table).toBe('blog_posts');
    expect(body.action).toBe('select');
    expect(body.fields).toBe('id, title, slug, published_at');
    expect(body.orderBy).toEqual([
      { column: 'published_at', ascending: false },
    ]);
    expect(body.range).toEqual({ from: 0, to: 11 });
    expect(body.filters).toEqual([
      { col: 'status', op: 'eq', val: 'published' },
      { col: 'deleted_at', op: 'is', val: null },
      { col: 'published_at', op: 'lte', val: '2026-07-17T00:00:00.000Z' },
    ]);
  });
});

describe('shim response handling', () => {
  it('attaches X-Total-Count from the response header when select asked for count:exact', async () => {
    const result = await flush(
      supabase.from('blog_posts').select('*', { count: 'exact' }),
    );
    expect(result).toMatchObject({ data: [{ id: 1, title: 'hello' }], count: 42, error: null });
  });

  it('does not attach a count when the select did not ask for one', async () => {
    const result = (await flush(supabase.from('blog_posts').select('*'))) as Record<string, unknown>;
    expect(result).toMatchObject({ data: [{ id: 1, title: 'hello' }], error: null });
    // The result shape should NOT contain a count key.
    expect(result.count).toBeUndefined();
  });

  it('returns the head count as a number for select with head: true', async () => {
    responseFactory = () => new Response(JSON.stringify(7), { status: 200 });
    const result = await flush(
      supabase.from('blog_posts').select('*', { head: true }),
    );
    expect(result).toEqual({ data: null, count: 7, error: null });
  });

  it('unwraps a single row when .single() is used', async () => {
    const result = await flush(
      supabase.from('blog_posts').select('*').eq('id', '1').single(),
    );
    expect(result).toMatchObject({ data: { id: 1, title: 'hello' }, error: null });
  });
});

describe('shim unauthenticated path', () => {
  it('does not send an Authorization header when no session is stored', async () => {
    originalLocalStorage.removeItem('satset-session');
    await flush(supabase.from('blog_posts').select('*'));
    const init = calls[0].init;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBeUndefined();
  });

  it('sends a Bearer token when a session is stored', async () => {
    originalLocalStorage.setItem(
      'satset-session',
      JSON.stringify({ access_token: 'jwt-abc' }),
    );
    await flush(supabase.from('notes').select('*'));
    const init = calls[0].init;
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer jwt-abc');
    originalLocalStorage.removeItem('satset-session');
  });
});

describe('shim error handling', () => {
  it('returns an error object on a non-2xx response (no throw)', async () => {
    responseFactory = () =>
      new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    // The shim returns { data: null, error: {...} } rather than throwing
    // (this is the contract BlogService uses for `if (error) throw error`).
    const result = (await flush(supabase.from('notes').select('*'))) as Record<string, unknown>;
    expect(result.error).toEqual({ message: 'Unauthorized' });
    expect(result.data).toBeNull();
  });
});

describe('shim auth', () => {
  const sessionBody = () =>
    new Response(JSON.stringify({ session: { access_token: 't', user: { id: 'u1' } } }), { status: 200 });

  it('treats a signup that needs email verification as success without storing a session', async () => {
    originalLocalStorage.removeItem('satset-session');
    responseFactory = () =>
      new Response(JSON.stringify({ verification_required: true, email: 'a@example.com', email_sent: true }), { status: 201 });
    const result = await supabase.auth.signUp({ email: 'a@example.com', password: 'rahasia-123', options: {} });
    expect(result.error).toBeNull();
    expect(result.data.session).toBeNull();
    expect(result.data.verificationRequired).toBe(true);
    expect(originalLocalStorage.getItem('satset-session')).toBeNull();
  });

  it('passes the server error code through when login is refused for an unverified email', async () => {
    responseFactory = () =>
      new Response(JSON.stringify({ error: 'Email not verified', code: 'email_unverified' }), { status: 403 });
    const result = await supabase.auth.signInWithPassword({ email: 'a@example.com', password: 'rahasia-123' });
    expect(result.error?.code).toBe('email_unverified');
  });

  it('posts the email and captcha token to the resend endpoint', async () => {
    responseFactory = () => new Response(JSON.stringify({ ok: true }), { status: 200 });
    const result = await supabase.auth.resendVerification('a@example.com', 'tok-resend');
    expect(result.error).toBeNull();
    expect(calls[0].url).toBe('/api/auth/resend-verification');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ email: 'a@example.com', captchaToken: 'tok-resend' });
  });

  it('reports the rate limit code from the resend endpoint', async () => {
    responseFactory = () =>
      new Response(JSON.stringify({ error: 'wait', code: 'rate_limited' }), { status: 429 });
    const result = await supabase.auth.resendVerification('a@example.com', 'tok');
    expect(result.error?.code).toBe('rate_limited');
  });

  it('posts the token to the verify endpoint and reports an invalid link', async () => {
    responseFactory = () => new Response(JSON.stringify({ verified: true }), { status: 200 });
    expect((await supabase.auth.verifyEmail('ev1.abc.def', 'rahasia-123')).error).toBeNull();
    expect(calls[0].url).toBe('/api/auth/verify-email');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ token: 'ev1.abc.def', password: 'rahasia-123' });

    responseFactory = () =>
      new Response(JSON.stringify({ error: 'Invalid or expired link', code: 'invalid_token' }), { status: 400 });
    expect((await supabase.auth.verifyEmail('ev1.bad', 'rahasia-123')).error?.code).toBe('invalid_token');
  });

  it('sends the captcha token from options in the login body', async () => {
    responseFactory = sessionBody;
    await supabase.auth.signInWithPassword({
      email: 'a@example.com',
      password: 'rahasia-123',
      options: { captchaToken: 'tok-login' },
    });
    expect(calls[0].url).toBe('/api/auth/login');
    expect(JSON.parse(String(calls[0].init.body)).captchaToken).toBe('tok-login');
    originalLocalStorage.removeItem('satset-session');
  });

  it('sends the captcha token from options in the signup body', async () => {
    responseFactory = sessionBody;
    await supabase.auth.signUp({
      email: 'a@example.com',
      password: 'rahasia-123',
      options: { captchaToken: 'tok-signup', data: { display_name: 'A' } },
    });
    expect(calls[0].url).toBe('/api/auth/signup');
    expect(JSON.parse(String(calls[0].init.body)).captchaToken).toBe('tok-signup');
    originalLocalStorage.removeItem('satset-session');
  });

  it('reports an error for reset password instead of a fake success', async () => {
    const result = await supabase.auth.resetPasswordForEmail('a@example.com');
    expect(result.error?.message).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('reports an error for a magic link instead of a fake success', async () => {
    const result = await supabase.auth.signInWithOtp({ email: 'a@example.com', options: { captchaToken: 'tok' } });
    expect(result.error?.message).toBeTruthy();
    expect(calls).toHaveLength(0);
  });
});
