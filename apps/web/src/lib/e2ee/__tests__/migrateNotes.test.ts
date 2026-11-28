import { describe, it, expect, vi, beforeAll } from 'vitest';
import {
  deriveEncryptionKey,
  encryptText,
  PBKDF2_ITERATIONS_V1,
  PBKDF2_ITERATIONS_V2,
} from '../../encryption';
import type { LocalNote, SyncQueueItem } from '../../db';
import { generateDek, encryptV3, decryptV3, isV3 } from '../keys';
import {
  migrateNotes,
  type LegacyServerNote,
  type MigratedNote,
  type LocalMigrationStore,
} from '../migrateNotes';

// PBKDF2 at 600k iterations is slow on shared CI machines.
vi.setConfig({ testTimeout: 60_000 });

const USER_ID = '7b0d8c1e-3f52-4a8e-9d61-2c4f5e6a7b8c';
const EMAIL = 'iwan@example.com';
const SALT = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
const KEY_ID = 'k1';

const PLAIN = {
  plainTitle: 'Belanja mingguan',
  plainContent: 'Telur | susu | roti',
  v1Title: 'Catatan lama v1',
  v1Content: 'Isi dari masa 100 ribu iterasi',
  v2Title: 'Catatan v2 tanpa email',
  v2Content: 'Ditulis saat email OAuth kosong',
  nvTitle: 'Catatan tanpa versi',
  nvContent: 'Kolom encryption_version kosong',
  flagTitle: 'Bendera salah',
  flagContent: 'encrypted = 0 tapi isinya v2',
  v3Title: 'Sudah v3',
  v3Content: 'Tidak boleh disentuh',
  localTitle: 'Draf offline',
  localContent: 'Belum tersinkron ke server',
  queueTitle: 'Antrean lama',
  queueContent: 'Payload sync_queue berformat v2',
};

// Same names and order as useEncryption.ts builds them: '' = userId:email, _fb = userId:, _fb2 = userId.
const keyring: Record<string, CryptoKey> = {};
let dek: CryptoKey;

beforeAll(async () => {
  const variants: [string, string][] = [
    [`${USER_ID}:${EMAIL}`, ''],
    [`${USER_ID}:`, '_fb'],
    [USER_ID, '_fb2'],
  ];
  for (const [passphrase, suffix] of variants) {
    keyring[`v1${suffix}`] = await deriveEncryptionKey(passphrase, SALT, PBKDF2_ITERATIONS_V1);
    keyring[`v2${suffix}`] = await deriveEncryptionKey(passphrase, SALT, PBKDF2_ITERATIONS_V2);
  }
  dek = await generateDek();
}, 120_000);

// encryptText always writes the current 'v2' label; the label is not authenticated,
// so relabelling a 100k-iteration blob reproduces what old clients stored.
const asV1 = (blob: string): string => blob.replace(/^v2\|/, 'v1|');

const tamperCiphertext = (blob: string): string => {
  const parts = blob.split('|');
  parts[3] = (parts[3][0] === 'A' ? 'B' : 'A') + parts[3].slice(1);
  return parts.join('|');
};

interface Fixtures {
  notes: LegacyServerNote[];
  corrupt: LegacyServerNote;
  localNote: LocalNote;
  queueUpdate: SyncQueueItem;
  queueDelete: SyncQueueItem;
}

const buildFixtures = async (): Promise<Fixtures> => {
  const corrupt: LegacyServerNote = {
    id: 'n2-corrupt',
    title: await encryptText('Judul utuh', keyring.v2, SALT),
    content: tamperCiphertext(await encryptText('Isi yang rusak', keyring.v2, SALT)),
    encrypted: 1,
    encryption_version: 'v2',
  };
  const notes: LegacyServerNote[] = [
    { id: 'n1-plain', title: PLAIN.plainTitle, content: PLAIN.plainContent, encrypted: 0, encryption_version: null },
    corrupt,
    {
      id: 'n3-v1',
      title: asV1(await encryptText(PLAIN.v1Title, keyring.v1, SALT)),
      content: asV1(await encryptText(PLAIN.v1Content, keyring.v1, SALT)),
      encrypted: 1,
      encryption_version: 'v1',
    },
    {
      id: 'n4-v2-empty-email',
      title: await encryptText(PLAIN.v2Title, keyring.v2_fb, SALT),
      content: await encryptText(PLAIN.v2Content, keyring.v2_fb, SALT),
      encrypted: 1,
      encryption_version: 'v2',
    },
    {
      // Bare userId at 600k is the last key decryptText falls back to.
      id: 'n5-no-version',
      title: await encryptText(PLAIN.nvTitle, keyring.v2_fb2, SALT),
      content: await encryptText(PLAIN.nvContent, keyring.v2_fb2, SALT),
      encrypted: 1,
      encryption_version: null,
    },
    {
      id: 'n6-flag-mismatch',
      title: await encryptText(PLAIN.flagTitle, keyring.v2, SALT),
      content: await encryptText(PLAIN.flagContent, keyring.v2, SALT),
      encrypted: 0,
      encryption_version: null,
    },
    {
      id: 'n7-v3',
      title: await encryptV3(PLAIN.v3Title, dek, KEY_ID),
      content: await encryptV3(PLAIN.v3Content, dek, KEY_ID),
      encrypted: 1,
      encryption_version: 'v3',
    },
  ];
  const localNote: LocalNote = {
    id: 'local-1',
    user_id: USER_ID,
    title: PLAIN.localTitle,
    content: PLAIN.localContent,
    timestamp: 1,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    synced_at: 0,
  };
  const queueUpdate: SyncQueueItem = {
    id: 1,
    operation: 'update',
    note_id: 'queued-1',
    user_id: USER_ID,
    payload: {
      title: await encryptText(PLAIN.queueTitle, keyring.v2, SALT),
      content: await encryptText(PLAIN.queueContent, keyring.v2, SALT),
      encrypted: true,
    },
    created_at: 1,
    retries: 0,
  };
  const queueDelete: SyncQueueItem = {
    id: 2,
    operation: 'delete',
    note_id: 'deleted-1',
    user_id: USER_ID,
    payload: {},
    created_at: 2,
    retries: 0,
  };
  return { notes, corrupt, localNote, queueUpdate, queueDelete };
};

const makeServer = (notes: LegacyServerNote[], saveImpl?: (note: MigratedNote) => void) => {
  const rows = new Map(notes.map((n) => [n.id, { ...n }]));
  const list = vi.fn(async ({ offset, limit }: { offset: number; limit: number }) => {
    const all = [...rows.values()].sort((a, b) => a.id.localeCompare(b.id));
    return { notes: all.slice(offset, offset + limit).map((r) => ({ ...r })), total: all.length };
  });
  const save = vi.fn(async (note: MigratedNote) => {
    saveImpl?.(note);
    const prev = rows.get(note.id);
    if (!prev) throw new Error(`unknown note ${note.id}`);
    rows.set(note.id, { ...prev, ...note });
  });
  return { rows, list, save };
};

const makeLocal = (notes: LocalNote[], queue: SyncQueueItem[]) => {
  const state = {
    notes: new Map(notes.map((n) => [n.id, structuredClone(n)])),
    queue: new Map(queue.map((q) => [q.id as number, structuredClone(q)])),
  };
  const store = {
    listUnsynced: vi.fn(async () => [...state.notes.values()].map((n) => structuredClone(n))),
    saveLocal: vi.fn(async (note: LocalNote) => {
      state.notes.set(note.id, structuredClone(note));
    }),
    listQueue: vi.fn(async () => [...state.queue.values()].map((q) => structuredClone(q))),
    saveQueueItem: vi.fn(async (item: SyncQueueItem) => {
      state.queue.set(item.id as number, structuredClone(item));
    }),
  } satisfies LocalMigrationStore;
  return { state, store };
};

const emptyLocal = () => makeLocal([], []).store;

const noSleep = async (_ms: number): Promise<void> => {};

const plainNotes = (count: number): LegacyServerNote[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `p-${String(i).padStart(3, '0')}`,
    title: `Judul ${i}`,
    content: `Isi ${i}`,
    encrypted: 0,
    encryption_version: null,
  }));

interface TimedRequest {
  kind: 'list' | 'save';
  id?: string;
  at: number;
}

// The injected sleep advances a virtual clock and every server request is stamped with it,
// so pacing is measured in virtual milliseconds and the tests never wait for real.
const makeTimedServer = (
  notes: LegacyServerNote[],
  fail: { onList?: () => void; onSave?: (note: MigratedNote) => void } = {},
) => {
  const server = makeServer(notes, fail.onSave);
  const requests: TimedRequest[] = [];
  let clock = 0;
  return {
    rows: server.rows,
    requests,
    sleep: async (ms: number) => {
      clock += ms;
    },
    list: async (page: { offset: number; limit: number }) => {
      requests.push({ kind: 'list', at: clock });
      fail.onList?.();
      return server.list(page);
    },
    save: async (note: MigratedNote) => {
      requests.push({ kind: 'save', id: note.id, at: clock });
      return server.save(note);
    },
  };
};

const runTimed = (server: ReturnType<typeof makeTimedServer>) =>
  migrateNotes({
    list: server.list,
    save: server.save,
    sleep: server.sleep,
    legacyKeyring: keyring,
    dek,
    keyId: KEY_ID,
    local: emptyLocal(),
  });

const expectV3Text = async (blob: string | null | undefined, expected: string) => {
  expect(typeof blob).toBe('string');
  expect(isV3(blob as string)).toBe(true);
  expect(await decryptV3(blob as string, dek)).toBe(expected);
};

describe('migrateNotes', () => {
  it('converts plaintext, v1, v2, no-version and flag-mismatch notes to v3 with the same text', async () => {
    const fx = await buildFixtures();
    const server = makeServer(fx.notes);

    const result = await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      sleep: noSleep,
    });

    const expected: [string, string, string][] = [
      ['n1-plain', PLAIN.plainTitle, PLAIN.plainContent],
      ['n3-v1', PLAIN.v1Title, PLAIN.v1Content],
      ['n4-v2-empty-email', PLAIN.v2Title, PLAIN.v2Content],
      ['n5-no-version', PLAIN.nvTitle, PLAIN.nvContent],
      ['n6-flag-mismatch', PLAIN.flagTitle, PLAIN.flagContent],
    ];
    for (const [id, title, content] of expected) {
      const row = server.rows.get(id);
      expect(row?.encryption_version, id).toBe('v3');
      expect(Boolean(row?.encrypted), id).toBe(true);
      await expectV3Text(row?.title, title);
      await expectV3Text(row?.content, content);
    }
    expect(result.migrated).toBe(5);
  });

  it('skips notes that are already v3 without saving them', async () => {
    const fx = await buildFixtures();
    const server = makeServer(fx.notes);
    const before = { ...server.rows.get('n7-v3') };

    const result = await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      sleep: noSleep,
    });

    expect(result.skipped).toBe(1);
    expect(server.save.mock.calls.some(([note]) => note.id === 'n7-v3')).toBe(false);
    expect(server.rows.get('n7-v3')).toEqual(before);
  });

  it('marks a corrupt note unreadable, keeps its ciphertext byte-identical, and continues the batch', async () => {
    const fx = await buildFixtures();
    const server = makeServer(fx.notes);

    const result = await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      sleep: noSleep,
    });

    expect(result.unreadable).toEqual(['n2-corrupt']);
    const row = server.rows.get('n2-corrupt');
    expect(row?.encryption_version).toBe('unreadable');
    expect(row?.title).toBe(fx.corrupt.title);
    expect(row?.content).toBe(fx.corrupt.content);
    // Notes listed after the corrupt one still migrate.
    expect(server.rows.get('n3-v1')?.encryption_version).toBe('v3');
  });

  it('retries a failing save, reports a note that fails every attempt, and continues the batch', async () => {
    const fx = await buildFixtures();
    let plainFailures = 0;
    const server = makeServer(fx.notes, (note) => {
      if (note.id === 'n1-plain' && plainFailures++ === 0) throw new Error('network blip');
      if (note.id === 'n3-v1') throw new Error('server down');
    });
    const original = { ...server.rows.get('n3-v1') };

    const result = await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      sleep: noSleep,
    });

    const callsFor = (id: string) => server.save.mock.calls.filter(([note]) => note.id === id).length;
    expect(callsFor('n1-plain')).toBe(2);
    expect(callsFor('n3-v1')).toBe(3);
    expect(server.rows.get('n1-plain')?.encryption_version).toBe('v3');
    expect(server.rows.get('n3-v1')).toEqual(original);
    expect(server.rows.get('n4-v2-empty-email')?.encryption_version).toBe('v3');
    expect(result.failed).toEqual(['n3-v1']);
    expect(result.unreadable).toEqual(['n2-corrupt']);
    expect(result.migrated).toBe(4);
  });

  it('keeps server requests at least 200 ms apart and at most 50 in any 10 s window', async () => {
    const server = makeTimedServer(plainNotes(120));

    const result = await runTimed(server);

    expect(result.migrated).toBe(120);
    const times = server.requests.map((r) => r.at);
    // 3 pages of 50 plus 120 saves: well over the 50 a window may hold, so the window check can fail.
    expect(times).toHaveLength(123);
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(200);
    const busiestWindow = Math.max(...times.map((t) => times.filter((u) => u >= t && u < t + 10_000).length));
    expect(busiestWindow).toBeLessThanOrEqual(50);
  });

  it('waits at least 11 s before retrying a failed server save, and the note ends migrated', async () => {
    let failures = 0;
    const server = makeTimedServer(plainNotes(3), {
      onSave: (note) => {
        if (note.id === 'p-001' && failures++ === 0) throw new Error('HTTP 429');
      },
    });

    const result = await runTimed(server);

    const tries = server.requests.filter((r) => r.id === 'p-001');
    expect(tries).toHaveLength(2);
    expect(tries[1].at - tries[0].at).toBeGreaterThanOrEqual(11_000);
    expect(server.rows.get('p-001')?.encryption_version).toBe('v3');
    expect(result.migrated).toBe(3);
    expect(result.failed).toEqual([]);
  });

  it('waits at least 11 s before retrying a failed list call, and the run completes', async () => {
    let failures = 0;
    const server = makeTimedServer(plainNotes(3), {
      onList: () => {
        if (failures++ === 0) throw new Error('HTTP 429');
      },
    });

    const result = await runTimed(server);

    const lists = server.requests.filter((r) => r.kind === 'list');
    expect(lists).toHaveLength(2);
    expect(lists[1].at - lists[0].at).toBeGreaterThanOrEqual(11_000);
    expect(result.migrated).toBe(3);
    expect(result.failed).toEqual([]);
  });

  it('tries a server save that always fails exactly 3 times and reports its id as failed', async () => {
    const server = makeTimedServer(plainNotes(3), {
      onSave: (note) => {
        if (note.id === 'p-001') throw new Error('HTTP 429');
      },
    });

    const result = await runTimed(server);

    expect(server.requests.filter((r) => r.id === 'p-001')).toHaveLength(3);
    expect(server.rows.get('p-001')?.encryption_version).toBeNull();
    expect(result.failed).toEqual(['p-001']);
    expect(result.migrated).toBe(2);
  });

  it('passes the listed title and content to save, keeping a null content as null', async () => {
    const fx = await buildFixtures();
    const titleOnly: LegacyServerNote = {
      id: 'n8-null-content',
      title: 'Hanya judul',
      content: null,
      encrypted: 0,
      encryption_version: null,
    };
    const server = makeServer([fx.notes[0], fx.corrupt, titleOnly]);

    await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      sleep: noSleep,
    });

    const savedFor = (id: string) => server.save.mock.calls.find(([note]) => note.id === id)?.[0];
    expect(savedFor('n1-plain')).toMatchObject({
      encryption_version: 'v3',
      originalTitle: PLAIN.plainTitle,
      originalContent: PLAIN.plainContent,
    });
    expect(savedFor('n8-null-content')).toMatchObject({
      encryption_version: 'v3',
      originalTitle: 'Hanya judul',
      originalContent: null,
    });
    expect(savedFor('n2-corrupt')).toMatchObject({
      encryption_version: 'unreadable',
      originalTitle: fx.corrupt.title,
      originalContent: fx.corrupt.content,
    });
  });

  it('calls onProgress with done and total once per batch', async () => {
    const fx = await buildFixtures();
    const server = makeServer(fx.notes);
    const onProgress = vi.fn();

    await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: emptyLocal(),
      batchSize: 2,
      onProgress,
      sleep: noSleep,
    });

    expect(onProgress.mock.calls).toEqual([
      [2, 7],
      [4, 7],
      [6, 7],
      [7, 7],
    ]);
  });

  it('re-encrypts an unsynced Dexie note and a legacy v2 sync_queue payload to v3', async () => {
    const fx = await buildFixtures();
    const server = makeServer([]);
    const local = makeLocal([fx.localNote], [fx.queueUpdate, fx.queueDelete]);

    const result = await migrateNotes({
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: local.store,
      sleep: noSleep,
    });

    const note = local.state.notes.get('local-1');
    expect(note?.encrypted).toBe(true);
    await expectV3Text(note?.title, PLAIN.localTitle);
    await expectV3Text(note?.content, PLAIN.localContent);

    const queued = local.state.queue.get(1);
    expect(queued?.payload.encrypted).toBe(true);
    await expectV3Text(queued?.payload.title, PLAIN.queueTitle);
    await expectV3Text(queued?.payload.content, PLAIN.queueContent);

    expect(local.state.queue.get(2)).toEqual(fx.queueDelete);
    expect(local.store.saveQueueItem.mock.calls.some(([item]) => item.id === 2)).toBe(false);
    expect(result.localMigrated).toBe(2);
  });

  it('changes nothing on a second call', async () => {
    const fx = await buildFixtures();
    const server = makeServer(fx.notes);
    const local = makeLocal([fx.localNote], [fx.queueUpdate, fx.queueDelete]);
    const args = {
      list: server.list,
      save: server.save,
      legacyKeyring: keyring,
      dek,
      keyId: KEY_ID,
      local: local.store,
      sleep: noSleep,
    };

    const first = await migrateNotes(args);
    expect(first.migrated).toBeGreaterThan(0);
    expect(first.localMigrated).toBeGreaterThan(0);
    expect(isV3(server.rows.get('n3-v1')?.content ?? '')).toBe(true);

    const serverSnapshot = structuredClone([...server.rows.entries()]);
    const localSnapshot = structuredClone({
      notes: [...local.state.notes.entries()],
      queue: [...local.state.queue.entries()],
    });
    server.save.mockClear();
    local.store.saveLocal.mockClear();
    local.store.saveQueueItem.mockClear();

    const second = await migrateNotes(args);

    expect(server.save).not.toHaveBeenCalled();
    expect(local.store.saveLocal).not.toHaveBeenCalled();
    expect(local.store.saveQueueItem).not.toHaveBeenCalled();
    expect([...server.rows.entries()]).toEqual(serverSnapshot);
    expect({ notes: [...local.state.notes.entries()], queue: [...local.state.queue.entries()] }).toEqual(
      localSnapshot,
    );
    expect(second).toEqual({
      migrated: 0,
      localMigrated: 0,
      skipped: 6,
      unreadable: ['n2-corrupt'],
      failed: [],
    });
  });
});
