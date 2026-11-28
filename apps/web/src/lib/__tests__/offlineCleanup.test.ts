import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

const { supabaseFrom } = vi.hoisted(() => ({ supabaseFrom: vi.fn() }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: supabaseFrom },
}));

// In-memory stand-in for the Dexie tables, so the test can assert what is
// left on the device after logout.
const fakeDb = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  function makeTable(primaryKey: string, autoIncrement: boolean) {
    let rows: Row[] = [];
    let nextId = 1;
    const collection = (match: (row: Row) => boolean) => ({
      toArray: async () => rows.filter(match).map((row) => ({ ...row })),
      first: async () => {
        const row = rows.find(match);
        return row ? { ...row } : undefined;
      },
      count: async () => rows.filter(match).length,
      delete: async () => {
        const before = rows.length;
        rows = rows.filter((row) => !match(row));
        return before - rows.length;
      },
      modify: async (changes: Row) => {
        rows = rows.map((row) => (match(row) ? { ...row, ...changes } : row));
      },
    });
    return {
      all: () => rows.map((row) => ({ ...row })),
      reset: () => {
        rows = [];
        nextId = 1;
      },
      where: (field: string) => ({
        equals: (value: unknown) => collection((row) => row[field] === value),
      }),
      get: async (key: unknown) => {
        const row = rows.find((r) => r[primaryKey] === key);
        return row ? { ...row } : undefined;
      },
      add: async (row: Row) => {
        const stored = autoIncrement ? { ...row, [primaryKey]: nextId++ } : { ...row };
        rows.push(stored);
        return stored[primaryKey];
      },
      put: async (row: Row) => {
        rows = rows.filter((r) => r[primaryKey] !== row[primaryKey]);
        rows.push({ ...row });
        return row[primaryKey];
      },
      update: async (key: unknown, changes: Row) => {
        let updated = 0;
        rows = rows.map((r) => {
          if (r[primaryKey] !== key) return r;
          updated = 1;
          return { ...r, ...changes };
        });
        return updated;
      },
      delete: async (key: unknown) => {
        rows = rows.filter((r) => r[primaryKey] !== key);
      },
    };
  }
  const notes = makeTable('id', false);
  const sync_queue = makeTable('id', true);
  const conflict_log = makeTable('id', true);
  return {
    notes,
    sync_queue,
    conflict_log,
    reset: () => {
      notes.reset();
      sync_queue.reset();
      conflict_log.reset();
    },
  };
});

vi.mock('@/lib/db', () => ({
  db: {
    notes: fakeDb.notes,
    sync_queue: fakeDb.sync_queue,
    conflict_log: fakeDb.conflict_log,
    transaction: async (...args: unknown[]) =>
      (args[args.length - 1] as () => Promise<unknown>)(),
  },
}));

import { clearAllLocalUserData, prepareLogout } from '../offlineCleanup';
import { saveDraft, loadDraft } from '../noteDraftStorage';
import { createKeyStore, type KeyStoreBackend } from '../e2ee/keyStore';
import { decryptV3, isV3 } from '../e2ee/keys';

const USER_ID = 'user-1';
const OTHER_USER_ID = 'user-2';
// isV3 only checks the shape, so these stand in for ciphertext the server may receive.
const V3_TITLE = 'v3|key-1|aXY=|dGl0bGU=';
const V3_CONTENT = 'v3|key-1|aXY=|Y29udGVudA==';
const PLAIN = { title: 'Judul rahasia', content: 'Isi rahasia' };

function localNote(id: string, userId: string, fields: { title: string; content: string } = { title: V3_TITLE, content: V3_CONTENT }) {
  return {
    id,
    user_id: userId,
    ...fields,
    timestamp: 1000,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: true,
    synced_at: 0,
  };
}

function memoryBackend(): KeyStoreBackend {
  const map = new Map<string, CryptoKey>();
  return {
    get: async (k) => map.get(k),
    set: async (k, v) => {
      map.set(k, v);
    },
    delete: async (k) => {
      map.delete(k);
    },
  };
}

// The device store only accepts a non-extractable DEK, like the one unwrapDek returns.
const deviceDek = (): Promise<CryptoKey> =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);

/** Serves user_keys with `keyId` and records every note row the push upserts. */
function serverRecordingUpserts(keyId: string) {
  const upserts: Array<Record<string, unknown>> = [];
  supabaseFrom.mockImplementation((table: string) => {
    const builder = {
      select: () => builder,
      eq: () => builder,
      delete: () => builder,
      maybeSingle: async () => ({ data: table === 'user_keys' ? { key_id: keyId } : null, error: null }),
      upsert: async (row: Record<string, unknown>) => {
        upserts.push(row);
        return { error: null };
      },
    };
    return builder;
  });
  return upserts;
}

async function seedPendingUpdate(noteId: string, fields?: { title: string; content: string }) {
  await fakeDb.notes.put(localNote(noteId, USER_ID, fields));
  await fakeDb.sync_queue.add({
    operation: 'update',
    note_id: noteId,
    user_id: USER_ID,
    payload: {},
    created_at: 1,
    retries: 0,
  });
}

function serverAcceptsUpsert() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    delete: () => builder,
    maybeSingle: async () => ({ data: null, error: null }),
    upsert: async () => ({ error: null }),
  };
  return builder;
}

beforeEach(() => {
  fakeDb.reset();
  supabaseFrom.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  // Drops the own-property override so the jsdom getter applies again.
  Reflect.deleteProperty(window.navigator, 'onLine');
});

function goOffline() {
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => false });
}

describe('clearAllLocalUserData', () => {
  it('clears Dexie, drafts, the offline query cache, the key and salt cache, and the query client for the user', async () => {
    await seedPendingUpdate('note-1');
    await fakeDb.notes.put(localNote('note-other', OTHER_USER_ID));
    await fakeDb.conflict_log.add({ note_id: 'note-1', user_id: USER_ID });
    saveDraft('note-1', 'Judul draf', 'Isi draf');
    localStorage.setItem('SATSET_OFFLINE_CACHE', '{"clientState":{"queries":[]}}');
    sessionStorage.setItem(`enc_key_cache_${USER_ID}`, 'legacy-key');
    sessionStorage.setItem(`enc_salt_${USER_ID}`, 'salt-user-1');
    sessionStorage.setItem(`enc_salt_${OTHER_USER_ID}`, 'salt-user-2');
    const queryClient = new QueryClient();
    queryClient.setQueryData(['notes', USER_ID], [{ id: 'note-1' }]);
    const clearSpy = vi.spyOn(queryClient, 'clear');

    await clearAllLocalUserData(USER_ID, queryClient);

    expect(fakeDb.notes.all().map((note) => note.id)).toEqual(['note-other']);
    expect(fakeDb.sync_queue.all()).toEqual([]);
    expect(fakeDb.conflict_log.all()).toEqual([]);
    expect(loadDraft('note-1')).toBeNull();
    expect(localStorage.getItem('SATSET_OFFLINE_CACHE')).toBeNull();
    expect(sessionStorage.getItem(`enc_key_cache_${USER_ID}`)).toBeNull();
    expect(sessionStorage.getItem(`enc_salt_${USER_ID}`)).toBeNull();
    expect(sessionStorage.getItem(`enc_salt_${OTHER_USER_ID}`)).toBe('salt-user-2');
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
  });

  it('removes the AI consent so the next account on this device is asked again', async () => {
    localStorage.setItem('satset-ai-consent-v1', '2026-11-09T00:00:00.000Z');

    await clearAllLocalUserData(USER_ID, new QueryClient());

    expect(localStorage.getItem('satset-ai-consent-v1')).toBeNull();
  });

  it('removes the photo consent too, so OCR asks again after logout', async () => {
    localStorage.setItem('satset-ai-photo-consent-v1', '2026-11-10T00:00:00.000Z');

    await clearAllLocalUserData(USER_ID, new QueryClient());

    expect(localStorage.getItem('satset-ai-photo-consent-v1')).toBeNull();
  });

  it('removes the recent forum searches, so the next account on this device does not see them', async () => {
    localStorage.setItem('forum_recent_searches', JSON.stringify(['gaji pertama']));

    await clearAllLocalUserData(USER_ID, new QueryClient());

    expect(localStorage.getItem('forum_recent_searches')).toBeNull();
  });
});

describe('prepareLogout', () => {
  it('reports pending changes when the push fails and deletes nothing', async () => {
    supabaseFrom.mockImplementation(() => {
      throw new Error('offline');
    });
    await seedPendingUpdate('note-1');
    saveDraft('note-1', 'Judul draf', 'Isi draf');
    localStorage.setItem('SATSET_OFFLINE_CACHE', '{"clientState":{"queries":[]}}');

    const result = await prepareLogout(USER_ID);

    expect(result).toEqual({ pending: 1 });
    expect(supabaseFrom).toHaveBeenCalled();
    expect(fakeDb.notes.all()).toHaveLength(1);
    expect(fakeDb.sync_queue.all()).toHaveLength(1);
    expect(loadDraft('note-1')).not.toBeNull();
    expect(localStorage.getItem('SATSET_OFFLINE_CACHE')).not.toBeNull();
  });

  it('pushes the queue first and reports zero pending when the push succeeds', async () => {
    supabaseFrom.mockImplementation(() => serverAcceptsUpsert());
    await seedPendingUpdate('note-1');

    const result = await prepareLogout(USER_ID);

    expect(result).toEqual({ pending: 0 });
    expect(fakeDb.sync_queue.all()).toEqual([]);
    expect(fakeDb.notes.all()).toHaveLength(1);
  });

  it('skips the push while offline so the retry budget is not spent', async () => {
    supabaseFrom.mockImplementation(() => serverAcceptsUpsert());
    await seedPendingUpdate('note-1');
    goOffline();

    const result = await prepareLogout(USER_ID);

    expect(result).toEqual({ pending: 1 });
    expect(supabaseFrom).not.toHaveBeenCalled();
    expect(fakeDb.sync_queue.all()[0].retries).toBe(0);
  });

  it('reports pending -1 when the pending count cannot be read', async () => {
    supabaseFrom.mockImplementation(() => serverAcceptsUpsert());
    await seedPendingUpdate('note-1');
    const realWhere = fakeDb.sync_queue.where;
    vi.spyOn(fakeDb.sync_queue, 'where').mockImplementation((field: string) => ({
      equals: (value: unknown) => ({
        ...realWhere(field).equals(value),
        count: async () => {
          throw new Error('IndexedDB is closed');
        },
      }),
    }));

    const result = await prepareLogout(USER_ID);

    expect(result).toEqual({ pending: -1 });
  });

  it('encrypts a queued plain-text note to v3 with the device DEK before sending it', async () => {
    const dek = await deviceDek();
    const keyStore = createKeyStore(memoryBackend());
    await keyStore.put(USER_ID, dek);
    const upserts = serverRecordingUpserts('key-1');
    await seedPendingUpdate('note-1', PLAIN);

    const result = await prepareLogout(USER_ID, keyStore);

    expect(result).toEqual({ pending: 0 });
    expect(upserts).toHaveLength(1);
    const [sent] = upserts as Array<{ title: string; content: string; encryption_version?: string }>;
    expect(JSON.stringify(sent)).not.toContain('rahasia');
    expect(isV3(sent.title) && sent.title.startsWith('v3|key-1|')).toBe(true);
    expect(isV3(sent.content) && sent.content.startsWith('v3|key-1|')).toBe(true);
    expect(sent.encryption_version).toBe('v3');
    expect(await decryptV3(sent.title, dek)).toBe(PLAIN.title);
    expect(await decryptV3(sent.content, dek)).toBe(PLAIN.content);
  });

  it('keeps a queued plain-text note on the device, unsent, when this device has no DEK', async () => {
    const upserts = serverRecordingUpserts('key-1');
    await seedPendingUpdate('note-1', PLAIN);

    const result = await prepareLogout(USER_ID, createKeyStore(memoryBackend()));

    expect(upserts).toEqual([]);
    expect(result).toEqual({ pending: 1 });
    expect(fakeDb.sync_queue.all()[0].failed_at).toEqual(expect.any(Number));
    expect(fakeDb.notes.all()[0]).toMatchObject(PLAIN);
  });

  it('does not send a queued legacy-format note even when the DEK is available', async () => {
    const keyStore = createKeyStore(memoryBackend());
    await keyStore.put(USER_ID, await deviceDek());
    const upserts = serverRecordingUpserts('key-1');
    const legacy = 'v2|AAAAAAAAAAAAAAAAAAAAAA==|AAAAAAAAAAAAAAAA|AAAAAAAAAAAAAAAAAAAAAA==';
    await seedPendingUpdate('note-1', { title: legacy, content: V3_CONTENT });

    const result = await prepareLogout(USER_ID, keyStore);

    expect(upserts).toEqual([]);
    expect(result).toEqual({ pending: 1 });
    expect(fakeDb.sync_queue.all()[0].failed_at).toEqual(expect.any(Number));
    expect(fakeDb.notes.all()[0].title).toBe(legacy);
  });
});
