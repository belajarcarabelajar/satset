/**
 * @vitest-environment jsdom
 *
 * `.insert(x).select()`, `.update(x).eq(...).select()` and
 * `.delete().eq(...).select()` must still write: select() after a write keeps
 * the write action and asks the gateway to answer with the written rows.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const offlineCleanup = vi.hoisted(() => ({
  prepareLogout: vi.fn(),
  clearAllLocalUserData: vi.fn(),
  clearAllOfflineData: vi.fn(),
}));
vi.mock('@/lib/offlineCleanup', () => offlineCleanup);

import { supabase } from '../client';

const originalFetch = globalThis.fetch;
let fetchMock: ReturnType<typeof vi.fn>;

function sentBody(): Record<string, unknown> {
  const init = fetchMock.mock.calls[0][1] as RequestInit;
  return JSON.parse(init.body as string);
}

beforeEach(() => {
  fetchMock = vi.fn(async () =>
    new Response(JSON.stringify([{ id: 1, name: 'Tim' }]), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe('select() after a write', () => {
  it('insert().select() sends the insert with fields and returning', async () => {
    await supabase.from('teams').insert({ name: 'Tim' }).select();
    const body = sentBody();
    expect(body.action).toBe('insert');
    expect(body.data).toEqual({ name: 'Tim' });
    expect(body.fields).toBe('*');
    expect(body.returning).toBe(true);
  });

  it('insert().select(cols) sends the requested columns', async () => {
    await supabase.from('forum_threads').insert({ title: 'x' }).select('id').single();
    const body = sentBody();
    expect(body.action).toBe('insert');
    expect(body.fields).toBe('id');
    expect(body.returning).toBe(true);
  });

  it('update().eq().select().single() sends the update and resolves to one row', async () => {
    const result = await supabase.from('teams').update({ name: 'Tim' }).eq('id', 1).select().single();
    const body = sentBody();
    expect(body.action).toBe('update');
    expect(body.filters).toEqual([{ col: 'id', op: 'eq', val: 1 }]);
    expect(body.returning).toBe(true);
    expect(result).toEqual({ data: { id: 1, name: 'Tim' }, error: null });
  });

  it('delete().eq().select() sends the delete', async () => {
    const result = await supabase.from('shared_notes').delete().eq('id', 1).select();
    const body = sentBody();
    expect(body.action).toBe('delete');
    expect(body.returning).toBe(true);
    expect(result).toEqual({ data: [{ id: 1, name: 'Tim' }], error: null });
  });

  it('a write without select() does not ask for rows', async () => {
    await supabase.from('teams').update({ name: 'Tim' }).eq('id', 1);
    const body = sentBody();
    expect(body.action).toBe('update');
    expect(body).not.toHaveProperty('returning');
  });

  it('select() on a fresh builder is still a select', async () => {
    await supabase.from('teams').select('id');
    const body = sentBody();
    expect(body.action).toBe('select');
    expect(body.fields).toBe('id');
    expect(body).not.toHaveProperty('returning');
  });
});
