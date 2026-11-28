/**
 * @vitest-environment jsdom
 *
 * A 401 from any /api/... call means the server no longer accepts the
 * stored token (expired, or signed before tokens carried exp). The shim
 * must drop the session and emit SIGNED_OUT, but leave the offline data
 * alone: the Dexie sync queue is pushed after the same user signs in again.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const offlineCleanup = vi.hoisted(() => ({
  prepareLogout: vi.fn(),
  clearAllLocalUserData: vi.fn(),
  clearAllOfflineData: vi.fn(),
}));
vi.mock('@/lib/offlineCleanup', () => offlineCleanup);

import { supabase } from '../client';

const SESSION_KEY = 'satset-session';
const session = { access_token: 'token-a', user: { id: 'user-1', email: 'a@example.com' } };

const originalFetch = globalThis.fetch;
let listener: ReturnType<typeof vi.fn>;
let unsubscribe: () => void;

function unauthorized(): Response {
  return new Response(JSON.stringify({ error: 'Unauthorized' }), {
    status: 401,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(async () => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  globalThis.fetch = vi.fn(async () => unauthorized()) as typeof fetch;
  listener = vi.fn();
  unsubscribe = supabase.auth.onAuthStateChange(listener).data.subscription.unsubscribe;
  // onAuthStateChange fires its initial event on a 0 ms timer; let it pass first.
  await new Promise((resolve) => setTimeout(resolve, 0));
  listener.mockClear();
  Object.values(offlineCleanup).forEach((fn) => fn.mockClear());
});

afterEach(() => {
  unsubscribe();
  globalThis.fetch = originalFetch;
  localStorage.removeItem(SESSION_KEY);
});

const callSites: Array<[string, () => PromiseLike<unknown>]> = [
  ["from('notes').select()", () => supabase.from('notes').select()],
  ['rpc()', () => supabase.rpc('some_fn')],
  ['storage.upload()', () => supabase.storage.from('avatars').upload('a.png', new Blob(['x']))],
  ['storage.remove()', () => supabase.storage.from('avatars').remove(['a.png'])],
  ['functions.invoke()', () => supabase.functions.invoke('generate-ai-content', { body: {} })],
];

describe('401 from the API', () => {
  it.each(callSites)('%s removes the session and emits SIGNED_OUT', async (_name, call) => {
    const result = (await call()) as { error: unknown };

    expect(result.error).toBeTruthy();
    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(listener).toHaveBeenCalledWith('SIGNED_OUT', null);
  });

  it('leaves the offline data and sync queue untouched', async () => {
    await supabase.from('notes').select();

    expect(localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(offlineCleanup.prepareLogout).not.toHaveBeenCalled();
    expect(offlineCleanup.clearAllLocalUserData).not.toHaveBeenCalled();
    expect(offlineCleanup.clearAllOfflineData).not.toHaveBeenCalled();
  });

  it('keeps a newer session when a request sent with an older token gets 401', async () => {
    const newer = { ...session, access_token: 'token-b' };
    globalThis.fetch = vi.fn(async () => {
      // The user signs in again while the old request is still in flight.
      localStorage.setItem(SESSION_KEY, JSON.stringify(newer));
      return unauthorized();
    }) as typeof fetch;

    await supabase.from('notes').select();

    expect(JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null')).toEqual(newer);
    expect(listener).not.toHaveBeenCalledWith('SIGNED_OUT', null);
  });
});
