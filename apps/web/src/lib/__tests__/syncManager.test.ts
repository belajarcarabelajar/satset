import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { supabaseFrom } = vi.hoisted(() => ({ supabaseFrom: vi.fn() }));

// Mock supabase client (imported transitively by syncManager)
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: supabaseFrom },
}));

// In-memory stand-in for the Dexie tables, so queue state can be asserted
// across several pushLocalDifferences calls.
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

// Mock Dexie/IndexedDB (imported transitively by syncManager)
vi.mock('@/lib/db', () => ({
  db: {
    notes: fakeDb.notes,
    sync_queue: fakeDb.sync_queue,
    conflict_log: fakeDb.conflict_log,
    transaction: async (...args: unknown[]) =>
      (args[args.length - 1] as () => Promise<unknown>)(),
  },
}));

// Mock conflictResolver (imported by syncManager)
vi.mock('@/lib/conflictResolver', () => ({
  detectConflict: vi.fn().mockReturnValue(false),
  resolveConflict: vi.fn(),
  logConflict: vi.fn().mockResolvedValue(undefined),
}));

import { SyncManager } from '../syncManager';

// Use a fresh SyncManager per test (not the singleton) to avoid cross-contamination
function createTestManager(): SyncManager {
  return new SyncManager();
}

describe('SyncManager scheduler', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should restart scheduler after stop (isDestroyed flag is reset)', () => {
    const manager = createTestManager();
    const onSync = vi.fn().mockResolvedValue(undefined);

    // Start → runs normally
    manager.startScheduler({ onSync, intervalMs: 1000 });

    // Stop → sets isDestroyed
    manager.stopScheduler();

    // Restart → should work (isDestroyed is reset)
    manager.startScheduler({ onSync, intervalMs: 1000 });

    // Advance timer → onSync should be called
    vi.advanceTimersByTime(1500);

    // The periodic sync should have fired
    expect(onSync).toHaveBeenCalled();

    // Cleanup
    manager.stopScheduler();
  });

  it('should not create duplicate intervals on repeated startScheduler calls', () => {
    const manager = createTestManager();
    const onSync = vi.fn().mockResolvedValue(undefined);

    // Start twice without stop
    manager.startScheduler({ onSync, intervalMs: 1000 });
    manager.startScheduler({ onSync, intervalMs: 1000 });

    // Advance timer
    vi.advanceTimersByTime(1500);

    // Should only fire once per interval, not twice (no duplicate intervals)
    expect(onSync).toHaveBeenCalledTimes(1);

    // Cleanup
    manager.stopScheduler();
  });

  it('should not fire after stopScheduler is called', () => {
    const manager = createTestManager();
    const onSync = vi.fn().mockResolvedValue(undefined);

    manager.startScheduler({ onSync, intervalMs: 1000 });
    manager.stopScheduler();

    // Advance timer past the interval
    vi.advanceTimersByTime(2000);

    // onSync should not have been called after stop
    expect(onSync).not.toHaveBeenCalled();
  });
});

const USER_ID = 'user-1';

function localNote(id: string) {
  return {
    id,
    user_id: USER_ID,
    title: 'Judul',
    content: 'Isi',
    timestamp: 1000,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    synced_at: 0,
  };
}

// The OCC select finds no remote row, then the upsert is rejected by the server.
function serverRejectsUpsert() {
  const builder = {
    select: () => builder,
    eq: () => builder,
    delete: () => builder,
    maybeSingle: async () => ({ data: null, error: null }),
    upsert: async () => ({ error: { message: 'network down' } }),
  };
  return builder;
}

describe('SyncManager enqueueOperation', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('keeps a queued delete when an update is enqueued after it', async () => {
    const manager = createTestManager();

    await manager.enqueueOperation('delete', 'note-1', USER_ID, {});
    await manager.enqueueOperation('update', 'note-1', USER_ID, { title: 'Baru' });

    const queue = await manager.getPendingQueue(USER_ID);
    expect(queue).toHaveLength(1);
    expect(queue[0].operation).toBe('delete');
  });

  it('turns a queued update into a delete when a delete follows', async () => {
    const manager = createTestManager();

    await manager.enqueueOperation('update', 'note-1', USER_ID, { title: 'Baru' });
    await manager.enqueueOperation('delete', 'note-1', USER_ID, {});

    const queue = await manager.getPendingQueue(USER_ID);
    expect(queue).toHaveLength(1);
    expect(queue[0].operation).toBe('delete');
  });

  it('re-arms a failed item when the note is enqueued again, so the next push retries it', async () => {
    const manager = createTestManager();
    supabaseFrom.mockImplementation(() => serverRejectsUpsert());
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: {},
      created_at: 1,
      retries: 5,
      failed_at: 2000,
    });

    await manager.enqueueOperation('update', 'note-1', USER_ID, { title: 'Baru' });

    const [item] = fakeDb.sync_queue.all();
    expect(item.failed_at).toBeUndefined();
    expect(item.retries).toBe(0);

    await manager.pushLocalDifferences(USER_ID);
    expect(supabaseFrom).toHaveBeenCalled();
  });
});

describe('SyncManager pushLocalDifferences and the Free plan note limit', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('drops a queued create the server refuses with note_limit, and its local row, instead of retrying', async () => {
    const manager = createTestManager();
    supabaseFrom.mockImplementation(() => ({
      ...serverRejectsUpsert(),
      upsert: async () => ({ error: { message: 'Paket Free maksimal 50 catatan.', code: 'note_limit' } }),
    }));
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'create',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: {},
      created_at: 1,
      retries: 0,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(fakeDb.sync_queue.all()).toHaveLength(0);
    expect(fakeDb.notes.all()).toHaveLength(0);
  });

  it('keeps the local row when a queued update is refused with note_limit', async () => {
    const manager = createTestManager();
    supabaseFrom.mockImplementation(() => ({
      ...serverRejectsUpsert(),
      upsert: async () => ({ error: { message: 'Paket Free maksimal 50 catatan.', code: 'note_limit' } }),
    }));
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: {},
      created_at: 1,
      retries: 0,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(fakeDb.sync_queue.all()).toHaveLength(0);
    expect(fakeDb.notes.all()).toHaveLength(1);
  });
});

describe('SyncManager pushLocalDifferences retry limit', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('keeps an item that failed MAX_RETRIES times, marks it failed and still counts it as pending', async () => {
    const manager = createTestManager();
    supabaseFrom.mockImplementation(() => serverRejectsUpsert());
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: {},
      created_at: 1,
      retries: 0,
    });

    for (let attempt = 0; attempt < 5; attempt++) {
      await manager.pushLocalDifferences(USER_ID);
    }

    const queue = fakeDb.sync_queue.all();
    expect(queue).toHaveLength(1);
    expect(queue[0].retries).toBe(5);
    expect(typeof queue[0].failed_at).toBe('number');
    expect(await manager.getPendingCount(USER_ID)).toBe(1);
  });

  it('does not retry an item that is already marked failed', async () => {
    const manager = createTestManager();
    supabaseFrom.mockImplementation(() => serverRejectsUpsert());
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: {},
      created_at: 1,
      retries: 5,
      failed_at: 2000,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(supabaseFrom).not.toHaveBeenCalled();
    expect(fakeDb.sync_queue.all()).toHaveLength(1);
    expect(await manager.getPendingCount(USER_ID)).toBe(1);
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

type UpsertResult = { error: { message: string } | null };

// The OCC select finds no remote row; the upsert is supplied by the test.
function serverWithUpsert(upsert: (row: Record<string, unknown>) => Promise<UpsertResult>) {
  const builder = {
    select: () => builder,
    eq: () => builder,
    delete: () => builder,
    maybeSingle: async () => ({ data: null, error: null }),
    upsert,
  };
  return builder;
}

describe('SyncManager pushLocalDifferences queued payload', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('sends the queued offline edit instead of the stale IndexedDB copy', async () => {
    const manager = createTestManager();
    const upsert = vi.fn(async (_row: Record<string, unknown>): Promise<UpsertResult> => ({ error: null }));
    supabaseFrom.mockImplementation(() => serverWithUpsert(upsert));
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1', title: 'Judul baru', timestamp: 2000 },
      created_at: 1,
      retries: 0,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toMatchObject({
      id: 'note-1',
      title: 'Judul baru',
      content: 'Isi',
      timestamp: 2000,
    });
    expect(fakeDb.sync_queue.all()).toHaveLength(0);
    const [stored] = fakeDb.notes.all();
    expect(stored.title).toBe('Judul baru');
    expect(stored.timestamp).toBe(2000);
    expect(stored.content).toBe('Isi');
  });

  it('ignores unset fields and the unreadable placeholder in a queued payload', async () => {
    const manager = createTestManager();
    const upsert = vi.fn(async (_row: Record<string, unknown>): Promise<UpsertResult> => ({ error: null }));
    supabaseFrom.mockImplementation(() => serverWithUpsert(upsert));
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1', title: undefined, content: '[Unreadable]', pinned: true, timestamp: 2000 },
      created_at: 1,
      retries: 0,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toMatchObject({
      title: 'Judul',
      content: 'Isi',
      pinned: true,
      timestamp: 2000,
    });
    expect(fakeDb.notes.all()[0]).toMatchObject({ title: 'Judul', content: 'Isi', pinned: true });
  });

  it('does not apply a queued payload that is older than the local note', async () => {
    const manager = createTestManager();
    const upsert = vi.fn(async (_row: Record<string, unknown>): Promise<UpsertResult> => ({ error: null }));
    supabaseFrom.mockImplementation(() => serverWithUpsert(upsert));
    await fakeDb.notes.put({ ...localNote('note-1'), title: 'Judul terbaru', timestamp: 3000 });
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1', title: 'Judul lama', timestamp: 2000 },
      created_at: 1,
      retries: 0,
    });

    await manager.pushLocalDifferences(USER_ID);

    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert.mock.calls[0][0]).toMatchObject({ title: 'Judul terbaru', timestamp: 3000 });
    expect(fakeDb.notes.all()[0].title).toBe('Judul terbaru');
  });

  it('keeps a queue entry that was enqueued again while its upsert was pending', async () => {
    const manager = createTestManager();
    const pending = deferred<UpsertResult>();
    const upsert = vi.fn((_row: Record<string, unknown>) => pending.promise);
    supabaseFrom.mockImplementation(() => serverWithUpsert(upsert));
    await fakeDb.notes.put(localNote('note-1'));
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1', title: 'Edit pertama', timestamp: 2000 },
      created_at: 1,
      retries: 0,
    });

    const push = manager.pushLocalDifferences(USER_ID);
    await vi.waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    await manager.enqueueOperation('update', 'note-1', USER_ID, { title: 'Edit kedua', timestamp: 3000 });
    pending.resolve({ error: null });
    await push;

    const queue = fakeDb.sync_queue.all();
    expect(queue).toHaveLength(1);
    expect(queue[0].retries).toBe(0);
    expect(queue[0].payload).toMatchObject({ title: 'Edit kedua', timestamp: 3000 });
  });
});

describe('SyncManager dequeueOperation', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('removes the entry of a note that was not enqueued again since the given time', async () => {
    const manager = createTestManager();
    await fakeDb.sync_queue.add({
      operation: 'create',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1' },
      created_at: 500,
      retries: 0,
    });

    expect(await manager.dequeueOperation('note-1', 500)).toBe(true);
    expect(fakeDb.sync_queue.all()).toHaveLength(0);
  });

  it('keeps an entry that was enqueued again after the given time', async () => {
    const manager = createTestManager();
    await fakeDb.sync_queue.add({
      operation: 'update',
      note_id: 'note-1',
      user_id: USER_ID,
      payload: { id: 'note-1', title: 'Edit' },
      created_at: 501,
      retries: 0,
    });

    expect(await manager.dequeueOperation('note-1', 500)).toBe(false);
    expect(fakeDb.sync_queue.all()).toHaveLength(1);
  });

  it('does nothing when the note has no entry', async () => {
    const manager = createTestManager();

    expect(await manager.dequeueOperation('note-1', 500)).toBe(false);
  });
});

type RemoteRow = {
  id: string;
  title: string;
  content: string | null;
  timestamp: number;
  pinned: boolean;
  labels: string[] | null;
  archived: boolean;
  encrypted: boolean;
  encryption_version: string | null;
};

function remoteRow(id: string, timestamp: number): RemoteRow {
  return {
    id,
    title: 'Judul server',
    content: 'Isi server',
    timestamp,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    encryption_version: null,
  };
}

// Serves the metadata scan from `rows` and hands the content fetch to the test.
function serverForPull(
  rows: RemoteRow[],
  fetchContent: () => Promise<{ data: RemoteRow[]; error: null }>
) {
  const order = vi.fn((_column: string, _options?: { ascending?: boolean }) => builder);
  const builder = {
    select: () => builder,
    eq: () => builder,
    order,
    range: async (from: number, to: number) => ({
      data: rows.slice(from, to + 1).map((row) => ({ id: row.id, timestamp: row.timestamp })),
      error: null,
    }),
    in: () => fetchContent(),
  };
  return { builder, order };
}

describe('SyncManager pullRemoteNotes', () => {
  beforeEach(() => {
    fakeDb.reset();
    supabaseFrom.mockReset();
  });

  it('keeps a local edit made while the remote content was being fetched', async () => {
    const manager = createTestManager();
    const rows = [remoteRow('note-1', 2000), remoteRow('note-2', 2000)];
    const pending = deferred<{ data: RemoteRow[]; error: null }>();
    const fetchContent = vi.fn(() => pending.promise);
    const { builder } = serverForPull(rows, fetchContent);
    supabaseFrom.mockImplementation(() => builder);
    await fakeDb.notes.put({ ...localNote('note-1'), synced_at: 900 });

    const pull = manager.pullRemoteNotes(USER_ID);
    await vi.waitFor(() => expect(fetchContent).toHaveBeenCalledTimes(1));
    await fakeDb.notes.put({ ...localNote('note-1'), title: 'Edit lokal', timestamp: 3000 });
    pending.resolve({ data: rows, error: null });
    const result = await pull;

    expect(result.success).toBe(true);
    // Control: the pull did write, the note that exists only on the server arrived.
    expect(result.inserted).toBe(1);
    const stored = fakeDb.notes.all().find((note) => note.id === 'note-1');
    expect(stored?.title).toBe('Edit lokal');
    expect(stored?.timestamp).toBe(3000);
  });

  it('pages the metadata scan in id order, a column that does not change between pages', async () => {
    const manager = createTestManager();
    const rows = [remoteRow('note-1', 2000)];
    const { builder, order } = serverForPull(rows, async () => ({ data: rows, error: null }));
    supabaseFrom.mockImplementation(() => builder);

    const result = await manager.pullRemoteNotes(USER_ID);

    expect(result.success).toBe(true);
    expect(result.remoteCount).toBe(1);
    expect(order).toHaveBeenCalledTimes(1);
    expect(order.mock.calls[0][0]).toBe('id');
  });
});
