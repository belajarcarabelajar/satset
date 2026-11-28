import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { useE2eeController, type E2eeValue, type PendingRecoveryKey } from '@/hooks/useE2ee';
import { createKeyStore, type KeyStoreBackend } from '@/lib/e2ee/keyStore';
import type { LocalMigrationStore } from '@/lib/e2ee/migrateNotes';
import type { LocalNote, SyncQueueItem } from '@/lib/db';
import {
  generateDek,
  wrapDek,
  unwrapDek,
  kekFromRecovery,
  kekFromPassphrase,
  newRecoveryKey,
  decryptV3,
  encryptV3,
  isV3,
} from '@/lib/e2ee/keys';
import { saveDraft } from '@/lib/noteDraftStorage';

const USER_ID = 'user-1';
const KEY_ID = 'key-1';
const PASS = 'kuda-lari-kencang-42';
const USER = { id: USER_ID, email: 'iwan@example.com' };
const SLOW = { timeout: 30_000 };
const TEST_TIMEOUT = 90_000;

// The DEK comes from the key store, so the wrapped values are never unwrapped here.
const MIGRATING_ROW = {
  user_id: USER_ID,
  wrapped_dek_pass: 'tidak-dipakai',
  pass_salt: btoa('0123456789abcdef'),
  kdf: 'PBKDF2-SHA256',
  kdf_iterations: 600000,
  wrapped_dek_recovery: 'tidak-dipakai',
  key_id: KEY_ID,
  migrated_at: null,
};

let dek: CryptoKey;
beforeAll(async () => {
  // The key store only accepts a non-extractable DEK, the shape unwrapDek returns.
  const kek = await kekFromRecovery(newRecoveryKey().bytes);
  dek = await unwrapDek(await wrapDek(await generateDek(), kek), kek);
});

interface Filter {
  col: string;
  op: string;
  val: unknown;
}

interface DbCall {
  table?: string;
  action?: string;
  fn?: string;
  filters?: Filter[];
}

/** Stands in for /api/db, the only network boundary the client shim talks to. */
const fakeServer = (opts: { row: Record<string, unknown> | null; notes?: Record<string, unknown>[]; rpcFails?: boolean }) => {
  const calls: DbCall[] = [];
  let row = opts.row;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as DbCall & { data?: Record<string, unknown> };
      calls.push(body);
      if (body.action === 'rpc') return opts.rpcFails ? json({ error: 'notes remain' }, 409) : json({ ok: true });
      if (body.table === 'user_keys') {
        if (body.action === 'insert') row = { ...body.data, migrated_at: null };
        return json(row ? [row] : []);
      }
      if (body.table === 'profiles') return json([{ encryption_salt: null }]);
      if (body.table === 'notes' && body.action === 'select') return json(opts.notes ?? []);
      return json([]);
    }),
  );
  return {
    calls,
    rpcCount: () => calls.filter((c) => c.action === 'rpc' && c.fn === 'e2ee_complete_migration').length,
  };
};

const mapBackend = (): KeyStoreBackend => {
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
};

const storeWithDek = async () => {
  const keyStore = createKeyStore(mapBackend());
  await keyStore.put(USER_ID, dek);
  return keyStore;
};

/** Stateful, so a second migration pass sees what the first one wrote. */
const makeLocal = (notes: LocalNote[], queue: SyncQueueItem[], onSave: () => void = () => {}) => {
  const state = {
    notes: new Map(notes.map((n) => [n.id, structuredClone(n)])),
    queue: new Map(queue.map((q) => [q.id as number, structuredClone(q)])),
  };
  const store: LocalMigrationStore = {
    listUnsynced: async () => [...state.notes.values()].map((n) => structuredClone(n)),
    saveLocal: async (note) => {
      onSave();
      state.notes.set(note.id, structuredClone(note));
    },
    listQueue: async () => [...state.queue.values()].map((q) => structuredClone(q)),
    saveQueueItem: async (item) => {
      onSave();
      state.queue.set(item.id as number, structuredClone(item));
    },
  };
  return { state, store };
};

beforeEach(() => {
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'token-1', user: { id: USER_ID, email: USER.email } }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

describe('Fase B review fixes', () => {
  it(
    'setup rewrites unsynced legacy items to v3 before the DEK is exposed',
    async () => {
      fakeServer({ row: null });
      const seenAtSave: { status: string; dek: boolean }[] = [];
      let current: () => E2eeValue = () => {
        throw new Error('not rendered yet');
      };
      const local = makeLocal(
        [
          {
            id: 'local-plain',
            user_id: USER_ID,
            title: 'Draf luring',
            content: 'isi luring',
            timestamp: 1,
            pinned: false,
            labels: [],
            archived: false,
            encrypted: false,
            synced_at: 0,
          },
        ],
        [
          {
            id: 7,
            operation: 'update',
            note_id: 'queued-plain',
            user_id: USER_ID,
            payload: { title: 'Judul antrean', content: 'isi antrean', encrypted: false },
            created_at: 1,
            retries: 0,
          },
        ],
        () => seenAtSave.push({ status: current().status, dek: current().dek !== null }),
      );
      const keyStore = createKeyStore(mapBackend());
      const factory = () => local.store;
      const { result } = renderHook(() => useE2eeController(USER, keyStore, factory));
      current = () => result.current;
      await waitFor(() => expect(result.current.status).toBe('needsSetup'), SLOW);

      let pending: PendingRecoveryKey | undefined;
      await act(async () => {
        pending = await result.current.setup(PASS);
      });
      await act(async () => {
        await pending?.commit();
      });
      await waitFor(() => expect(result.current.status).toBe('ready'), SLOW);

      expect(seenAtSave).toHaveLength(2);
      expect(seenAtSave).toEqual([
        { status: 'needsSetup', dek: false },
        { status: 'needsSetup', dek: false },
      ]);
      const stored = await keyStore.get(USER_ID);
      const note = local.state.notes.get('local-plain');
      expect(isV3(note?.title ?? '')).toBe(true);
      expect(await decryptV3(note?.content ?? '', stored as CryptoKey)).toBe('isi luring');
      const queued = local.state.queue.get(7);
      expect(isV3(queued?.payload.title ?? '')).toBe(true);
      expect(await decryptV3(queued?.payload.content ?? '', stored as CryptoKey)).toBe('isi antrean');
    },
    TEST_TIMEOUT,
  );

  it(
    'migration writes only update a row whose title and content still equal the listed values',
    async () => {
      const server = fakeServer({
        row: MIGRATING_ROW,
        notes: [
          { id: 'n-null', title: 'Hanya judul', content: null, encrypted: 0, encryption_version: null },
          { id: 'n-text', title: 'Judul dua', content: 'Isi dua', encrypted: 0, encryption_version: null },
        ],
      });
      const keyStore = await storeWithDek();
      const factory = () => makeLocal([], []).store;
      const { result } = renderHook(() => useE2eeController(USER, keyStore, factory));
      await waitFor(() => expect(result.current.status).toBe('ready'), SLOW);

      const updateFor = (id: string) =>
        server.calls.find(
          (c) =>
            c.table === 'notes' &&
            c.action === 'update' &&
            c.filters?.some((f) => f.col === 'id' && f.op === 'eq' && f.val === id),
        );
      expect(updateFor('n-null')?.filters).toEqual(
        expect.arrayContaining([
          { col: 'user_id', op: 'eq', val: USER_ID },
          { col: 'title', op: 'eq', val: 'Hanya judul' },
          { col: 'content', op: 'is', val: null },
        ]),
      );
      expect(updateFor('n-text')?.filters).toEqual(
        expect.arrayContaining([
          { col: 'title', op: 'eq', val: 'Judul dua' },
          { col: 'content', op: 'eq', val: 'Isi dua' },
        ]),
      );
      expect(result.current.migration).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'runs a failed migration again after logout and login in the same session',
    async () => {
      const server = fakeServer({ row: MIGRATING_ROW, rpcFails: true });
      const keyStore = await storeWithDek();
      const local = makeLocal([], []);
      const factory = () => local.store;
      const { result, rerender } = renderHook(
        ({ user }: { user: typeof USER | null }) => useE2eeController(user, keyStore, factory),
        { initialProps: { user: USER as typeof USER | null } },
      );
      await waitFor(() => expect(server.rpcCount()).toBe(1), SLOW);
      await waitFor(() => expect(result.current.migration?.error).toEqual(expect.any(String)), SLOW);

      rerender({ user: null });
      await waitFor(() => expect(result.current.status).toBe('loading'), SLOW);
      rerender({ user: USER });

      await waitFor(() => expect(server.rpcCount()).toBe(2), { timeout: 10_000 });
    },
    TEST_TIMEOUT,
  );

  it(
    'unlock rewrites plaintext drafts on the device to v3 and leaves v3 drafts unchanged',
    async () => {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const extractableDek = await generateDek();
      fakeServer({
        row: {
          ...MIGRATING_ROW,
          wrapped_dek_pass: await wrapDek(extractableDek, await kekFromPassphrase(PASS, salt)),
          pass_salt: btoa(String.fromCharCode(...salt)),
          migrated_at: '2026-11-01T00:00:00.000Z',
        },
      });
      saveDraft('plain-draft', 'Judul draf lama', 'isi draf lama');
      const v3Draft = JSON.stringify({
        title: await encryptV3('Judul v3', extractableDek, KEY_ID),
        content: await encryptV3('isi v3', extractableDek, KEY_ID),
        savedAt: 3,
      });
      localStorage.setItem('note-draft-v3-draft', v3Draft);
      // Drafts carry no owner: a plain draft of another user's note on a shared device stays as it is.
      saveDraft('foreign-draft', 'Judul pengguna lain', 'isi pengguna lain');
      const foreignBefore = localStorage.getItem('note-draft-foreign-draft');
      const keyStore = createKeyStore(mapBackend());
      const factory = () => ({ ...makeLocal([], []).store, ownsNote: async (noteId: string) => noteId !== 'foreign-draft' });
      const { result } = renderHook(() => useE2eeController(USER, keyStore, factory));
      await waitFor(() => expect(result.current.status).toBe('locked'), SLOW);
      expect(localStorage.getItem('note-draft-plain-draft')).toContain('isi draf lama');

      await act(async () => {
        await result.current.unlock(PASS);
      });

      expect(result.current.status).toBe('ready');
      const raw = localStorage.getItem('note-draft-plain-draft') ?? '';
      expect(raw).not.toContain('Judul draf lama');
      expect(raw).not.toContain('isi draf lama');
      const stored = JSON.parse(raw) as { title: string; content: string };
      const storedDek = (await keyStore.get(USER_ID)) as CryptoKey;
      expect(await decryptV3(stored.title, storedDek)).toBe('Judul draf lama');
      expect(await decryptV3(stored.content, storedDek)).toBe('isi draf lama');
      expect(localStorage.getItem('note-draft-v3-draft')).toBe(v3Draft);
      expect(localStorage.getItem('note-draft-foreign-draft')).toBe(foreignBefore);
    },
    TEST_TIMEOUT,
  );
});
