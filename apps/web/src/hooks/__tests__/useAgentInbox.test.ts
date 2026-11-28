import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { seal, unb64u } from '@satset/core';
import { useAgentInbox } from '@/hooks/useAgentInbox';
import { E2eeContext, type E2eeValue } from '@/hooks/useE2ee';
import { createInboxKey, type InboxKeyFields } from '@/lib/e2ee/inboxKey';
import { decryptV3, generateDek } from '@/lib/e2ee/keys';

vi.setConfig({ testTimeout: 20_000 });

const USER_ID = 'user-agent-1';
const KEY_ID = 'dek-2026-11';

type DbBody = { table?: string; action?: string; data?: Record<string, unknown>; filters?: { col: string; op: string; val: unknown }[] };
type InboxRow = { id: string; user_id: string; api_key_id: string; inbox_key_id: string; envelope: string; byte_size: number; created_at: string };

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let dbCalls: DbBody[];
let inbox: Map<string, InboxRow>;
let keyRow: InboxKeyFields;
let pubRaw: Uint8Array;
let dek: CryptoKey;

const noteInserts = () => dbCalls.filter((b) => b.table === 'notes' && b.action === 'insert');
const inboxDeletes = () => dbCalls.filter((b) => b.table === 'agent_inbox' && b.action === 'delete');
const idFilter = (b: DbBody) => b.filters?.find((f) => f.col === 'id')?.val;

const payload = (title: string) =>
  JSON.stringify({ v: 1, title, content: `isi ${title}`, labels: ['Agent'], source: { client: 'cli', harness: 'codex' }, created_at: '2026-11-28T08:00:00.000Z' });

const put = async (id: string, text: string) => {
  const envelope = await seal(text, pubRaw);
  inbox.set(id, { id, user_id: USER_ID, api_key_id: 'key-1', inbox_key_id: 'ik-1', envelope, byte_size: envelope.length, created_at: `2026-11-28T08:00:0${inbox.size}.000Z` });
};

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem('satset-session', JSON.stringify({ access_token: 'test-token', user: { id: USER_ID, email: 'agent@example.com' } }));
  dbCalls = [];
  inbox = new Map();
  dek = await generateDek();
  keyRow = await createInboxKey(dek);
  pubRaw = unb64u(keyRow.inbox_public_key);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/db') return jsonResponse({ error: `unexpected ${url}` }, 404);
      const body = JSON.parse(String(init?.body ?? '')) as DbBody;
      dbCalls.push(body);
      if (body.table === 'agent_inbox' && body.action === 'select') return jsonResponse([...inbox.values()]);
      if (body.table === 'user_keys' && body.action === 'select') return jsonResponse([keyRow]);
      if (body.table === 'notes' && body.action === 'insert') return jsonResponse([body.data]);
      if (body.table === 'agent_inbox' && body.action === 'delete') {
        inbox.delete(String(idFilter(body)));
        return jsonResponse([]);
      }
      return jsonResponse([]);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const e2ee = (keys: { dek: CryptoKey | null; keyId: string | null }): E2eeValue =>
  ({ status: keys.dek ? 'ready' : 'locked', dek: keys.dek, keyId: keys.keyId, loadError: null, migration: null }) as unknown as E2eeValue;

const renderInbox = async (keys: { dek: CryptoKey | null; keyId: string | null }, expected: number) => {
  const wrapper = ({ children }: { children: ReactNode }) => createElement(E2eeContext.Provider, { value: e2ee(keys) }, children);
  const hook = renderHook(() => useAgentInbox(), { wrapper });
  await waitFor(() => expect(hook.result.current.count).toBe(expected));
  return hook;
};

describe('useAgentInbox', () => {
  it('lists the pending agent items with their count', async () => {
    await put('agent-1', payload('Satu'));
    await put('agent-2', payload('Dua'));
    const { result } = await renderInbox({ dek: null, keyId: null }, 2);
    expect(result.current.items.map((i) => i.id)).toEqual(['agent-1', 'agent-2']);
  });

  it('imports every item when unlocked and empties the list', async () => {
    await put('agent-1', payload('Satu'));
    await put('agent-2', payload('Dua'));
    const { result } = await renderInbox({ dek, keyId: KEY_ID }, 2);

    let imported = -1;
    await act(async () => {
      imported = await result.current.importAll();
    });

    expect(imported).toBe(2);
    const titles = await Promise.all(noteInserts().map((b) => decryptV3(String(b.data?.title), dek)));
    expect(titles).toEqual(['Satu', 'Dua']);
    expect(inboxDeletes()).toHaveLength(2);
    await waitFor(() => expect(result.current.count).toBe(0));
  });

  it('refuses to import while locked and keeps the items', async () => {
    await put('agent-1', payload('Satu'));
    const { result } = await renderInbox({ dek: null, keyId: null }, 1);

    let imported = -1;
    await act(async () => {
      imported = await result.current.importAll();
    });

    expect(imported).toBe(0);
    expect(noteInserts()).toHaveLength(0);
    expect(inboxDeletes()).toHaveLength(0);
    expect(result.current.count).toBe(1);
  });

  it('keeps a failed item with its error until it is discarded', async () => {
    await put('agent-1', payload('Satu'));
    await put('agent-2', 'bukan amplop yang valid');
    inbox.set('agent-2', { ...inbox.get('agent-2')!, envelope: 's1|p256|rusak' });
    const { result } = await renderInbox({ dek, keyId: KEY_ID }, 2);

    await act(async () => {
      await result.current.importAll();
    });

    await waitFor(() => expect(result.current.count).toBe(1));
    expect(result.current.items.map((i) => i.id)).toEqual(['agent-2']);
    expect(result.current.errors['agent-2']).toEqual(expect.objectContaining({ stage: 'unseal' }));

    await act(async () => {
      await result.current.discard('agent-2');
    });

    expect(inboxDeletes().map(idFilter)).toContain('agent-2');
    expect(result.current.count).toBe(0);
    expect(result.current.errors['agent-2']).toBeUndefined();
  });
});
