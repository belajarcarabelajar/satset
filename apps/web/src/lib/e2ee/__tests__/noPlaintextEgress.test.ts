import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import type { User } from '@supabase/supabase-js';

// IndexedDB is a system boundary and jsdom has none: an in-memory stand-in lets the
// test read what the app stored locally (notes table and sync queue).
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

import { useNotesMutator } from '@/hooks/useNotesMutator';
import type { Note } from '@/hooks/useNotes';
import type { EncryptionConfig } from '@/types/encryption';
import { syncManager } from '@/lib/syncManager';
import { saveDraft } from '@/lib/noteDraftStorage';
import { generateDek, isV3 } from '../keys';

const USER_ID = '7b0d8c1e-3f52-4a8e-9d61-2c4f5e6a7b8c';
const KEY_ID = 'k1';
const SALT = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
const TITLE = 'Rapat anggaran rahasia';
const CONTENT = 'Angka final 42 juta untuk kuartal empat';
const TITLE_EDIT = 'Rapat anggaran revisi';
const CONTENT_EDIT = 'Angka revisi 45 juta setelah negosiasi';
const PLAINTEXTS = [TITLE, CONTENT, TITLE_EDIT, CONTENT_EDIT];

let dek: CryptoKey;
let legacyKey: CryptoKey;

beforeAll(async () => {
  dek = await generateDek();
  legacyKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
});

const ok = () =>
  new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
const unavailable = () =>
  new Response(JSON.stringify({ error: 'Service unavailable' }), { status: 503 });

const fetchSpy = vi.fn((..._args: [RequestInfo | URL, RequestInit?]) => Promise.resolve(ok()));

interface DbBody {
  table?: string;
  action?: string;
  data?: unknown;
}

const sentBodies = (): string[] =>
  fetchSpy.mock.calls.map(([, init]) => String(init?.body ?? ''));

const noteWrites = (): Record<string, unknown>[] =>
  sentBodies()
    .map((body) => JSON.parse(body || '{}') as DbBody)
    .filter((body) => body.table === 'notes' && body.data !== null && typeof body.data === 'object')
    .map((body) => body.data as Record<string, unknown>);

const expectNoPlaintext = (text: string) => {
  for (const plain of PLAINTEXTS) {
    expect(text).not.toContain(plain);
  }
};

const expectV3Fields = (row: Record<string, unknown>) => {
  for (const field of ['title', 'content'] as const) {
    if (field in row) {
      expect(isV3(String(row[field]))).toBe(true);
    }
  }
};

const renderMutator = (encryption: EncryptionConfig) => {
  let notes: Note[] = [];
  const setNotes = ((update: Note[] | ((prev: Note[]) => Note[])) => {
    notes = typeof update === 'function' ? update(notes) : update;
  }) as React.Dispatch<React.SetStateAction<Note[]>>;
  return renderHook(() =>
    useNotesMutator({
      user: { id: USER_ID } as unknown as User,
      setNotes,
      currentTier: 'pro',
      totalNotesCount: 0,
      setTotalNotesCount: vi.fn(),
      encryption,
      markJustDeleted: vi.fn(),
      activeNoteId: null,
      setActiveNoteId: vi.fn(),
    }),
  );
};

const unlocked = (): EncryptionConfig => ({
  isKeyReady: true,
  encryptionKey: legacyKey,
  encryptionSalt: SALT,
  keyring: { v2: legacyKey },
  dek,
  keyId: KEY_ID,
});

beforeEach(() => {
  fakeDb.reset();
  localStorage.clear();
  sessionStorage.clear();
  fetchSpy.mockReset();
  fetchSpy.mockImplementation(() => Promise.resolve(ok()));
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('no plaintext egress after unlock', () => {
  it('create, update, delete and save draft send and store only v3', async () => {
    const { result } = renderMutator(unlocked());

    let created: Note | null = null;
    await act(async () => {
      created = await result.current.createNote(TITLE, CONTENT);
    });
    const noteId = (created as Note | null)!.id;
    await act(async () => {
      await result.current.updateNote(noteId, { title: TITLE_EDIT, content: CONTENT_EDIT });
    });
    await act(async () => {
      await result.current.deleteNote(noteId);
    });
    await saveDraft(noteId, TITLE_EDIT, CONTENT_EDIT, { dek, keyId: KEY_ID });

    const writes = noteWrites();
    expect(writes.filter((row) => 'title' in row)).toHaveLength(2);
    for (const body of sentBodies()) {
      expectNoPlaintext(body);
    }
    for (const row of writes) {
      expectV3Fields(row);
    }
    expect(writes[0].encryption_version).toBe('v3');
    expect(writes[1].encryption_version).toBe('v3');

    for (let i = 0; i < localStorage.length; i++) {
      expectNoPlaintext(localStorage.getItem(localStorage.key(i)!) ?? '');
    }
  });

  it('offline create and update keep v3 in IndexedDB and the queue, and the push sends v3', async () => {
    const { result } = renderMutator(unlocked());

    fetchSpy.mockImplementation(() => Promise.resolve(unavailable()));
    let created: Note | null = null;
    await act(async () => {
      created = await result.current.createNote(TITLE, CONTENT);
    });
    const noteId = (created as Note | null)!.id;

    fetchSpy.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')));
    await act(async () => {
      await result.current.updateNote(noteId, { title: TITLE_EDIT, content: CONTENT_EDIT });
    });

    // The offline update is queued fire-and-forget; it turns the queued create into an update.
    await vi.waitFor(() => {
      expect(fakeDb.sync_queue.all()[0]?.operation).toBe('update');
    });

    const stored = fakeDb.notes.all();
    expect(stored).toHaveLength(1);
    expectNoPlaintext(JSON.stringify(stored));
    expectV3Fields(stored[0]);

    const queue = fakeDb.sync_queue.all();
    expect(queue).toHaveLength(1);
    expectNoPlaintext(JSON.stringify(queue));
    expectV3Fields(queue[0].payload as Record<string, unknown>);

    fetchSpy.mockReset();
    fetchSpy.mockImplementation(() => Promise.resolve(ok()));
    await syncManager.pushLocalDifferences(USER_ID);

    const pushed = noteWrites().filter((row) => 'title' in row);
    expect(pushed).toHaveLength(1);
    expectV3Fields(pushed[0]);
    expect(pushed[0].encryption_version).toBe('v3');
    for (const body of sentBodies()) {
      expectNoPlaintext(body);
    }
  });

  const unusableKeys: [string, () => Promise<EncryptionConfig>][] = [
    [
      'a DEK that cannot encrypt',
      async () => ({
        ...unlocked(),
        dek: await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']),
      }),
    ],
    ['a key id while the DEK is locked', async () => ({ ...unlocked(), dek: null })],
    [
      'a legacy key that cannot encrypt',
      async () => ({
        isKeyReady: true,
        encryptionKey: await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']),
        encryptionSalt: SALT,
        keyring: {},
        dek: null,
        keyId: null,
      }),
    ],
  ];

  it.each(unusableKeys)('with %s, nothing is sent or stored in plaintext', async (_label, config) => {
    const { result } = renderMutator(await config());

    let created: Note | null = null;
    await act(async () => {
      created = await result.current.createNote(TITLE, CONTENT);
    });
    let saved = true;
    await act(async () => {
      saved = await result.current.updateNote((created as Note | null)!.id, {
        title: TITLE_EDIT,
        content: CONTENT_EDIT,
      });
    });

    expect(noteWrites().filter((row) => 'title' in row)).toHaveLength(0);
    for (const body of sentBodies()) {
      expectNoPlaintext(body);
    }
    expect(saved).toBe(false);
    expectNoPlaintext(JSON.stringify(fakeDb.notes.all()));
    expectNoPlaintext(JSON.stringify(fakeDb.sync_queue.all()));
  });
});
