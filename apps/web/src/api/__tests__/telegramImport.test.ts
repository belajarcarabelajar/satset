import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useTelegramInbox } from '@/hooks/useTelegramInbox';
import { generateDek, decryptV3, isV3 } from '@/lib/e2ee/keys';

vi.setConfig({ testTimeout: 20_000 });

const USER_ID = 'user-telegram-1';
const KEY_ID = 'dek-2026-11';
const INBOX_ROW = {
  id: 'inbox-1',
  user_id: USER_ID,
  chat_id: 777,
  message_text: 'Beli kopi\nDua bungkus arabika untuk kantor',
  telegram_message_id: 42,
  processed: false,
  created_at: '2026-11-09T01:00:00.000Z',
  generated_title: null,
  generated_labels: null,
};

type DbBody = {
  table?: string;
  action?: string;
  data?: Record<string, unknown>;
  filters?: { col: string; op: string; val: unknown }[];
};

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let dbCalls: { raw: string; body: DbBody }[];
let notesWriteStatus: number;

const isNotesWrite = (b: DbBody) => b.table === 'notes' && (b.action === 'upsert' || b.action === 'insert');
const isInboxDelete = (b: DbBody) => b.table === 'telegram_inbox' && b.action === 'delete';
const noteWrites = () => dbCalls.filter((c) => isNotesWrite(c.body));
const inboxDeletes = () => dbCalls.filter((c) => isInboxDelete(c.body));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'test-token', user: { id: USER_ID, email: 'iwan@example.com' } }),
  );
  dbCalls = [];
  notesWriteStatus = 200;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/db') return jsonResponse({ error: `unexpected ${url}` }, 404);
      const raw = String(init?.body ?? '');
      const body = JSON.parse(raw) as DbBody;
      dbCalls.push({ raw, body });
      if (body.table === 'telegram_inbox' && body.action === 'select') return jsonResponse([INBOX_ROW]);
      if (isNotesWrite(body)) {
        return notesWriteStatus === 200 ? jsonResponse([]) : jsonResponse({ error: 'D1 tidak tersedia' }, notesWriteStatus);
      }
      if (isInboxDelete(body)) return jsonResponse([]);
      return jsonResponse([]);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

// NotificationDropdown still passes the legacy v2 key and salt positionally; the import
// must ignore them and use only the DEK.
const legacyArgs = async (): Promise<[CryptoKey, Uint8Array]> => [
  await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
  new Uint8Array(16),
];

const renderInbox = async (keys: { dek: CryptoKey | null; keyId: string | null }) => {
  const hook = renderHook(() => useTelegramInbox(keys));
  await waitFor(() => expect(hook.result.current.inboxCount).toBe(1));
  return hook;
};

describe('Telegram import into notes', () => {
  it('saves the message as a v3 note, then deletes the inbox row', async () => {
    const dek = await generateDek();
    const { result } = await renderInbox({ dek, keyId: KEY_ID });

    const [legacyKey, legacySalt] = await legacyArgs();
    let noteId: string | null = null;
    await act(async () => {
      noteId = await result.current.processSingleItem(INBOX_ROW.id, legacyKey, legacySalt);
    });

    expect(noteWrites()).toHaveLength(1);
    const saved = noteWrites()[0];
    const data = saved.body.data as Record<string, string | boolean>;
    expect(isV3(String(data.title))).toBe(true);
    expect(isV3(String(data.content))).toBe(true);
    expect(String(data.title).startsWith(`v3|${KEY_ID}|`)).toBe(true);
    expect(await decryptV3(String(data.title), dek)).toBe('Beli kopi');
    expect(await decryptV3(String(data.content), dek)).toBe('Dua bungkus arabika untuk kantor');
    expect(data.encryption_version).toBe('v3');
    expect(data.encrypted).toBe(true);
    expect(saved.raw).not.toContain('kopi');
    expect(saved.raw).not.toContain('arabika');

    expect(inboxDeletes()).toHaveLength(1);
    expect(JSON.stringify(inboxDeletes()[0].body.filters)).toContain(INBOX_ROW.id);
    expect(dbCalls.indexOf(saved)).toBeLessThan(dbCalls.indexOf(inboxDeletes()[0]));

    expect(noteId).toBe(data.id);
    expect(result.current.inboxCount).toBe(0);
  });

  it('keeps the inbox row when saving the note fails', async () => {
    notesWriteStatus = 500;
    const dek = await generateDek();
    const { result } = await renderInbox({ dek, keyId: KEY_ID });

    const [legacyKey, legacySalt] = await legacyArgs();
    let noteId: string | null = 'not-called';
    await act(async () => {
      noteId = await result.current.processSingleItem(INBOX_ROW.id, legacyKey, legacySalt);
    });

    expect(noteWrites()).toHaveLength(1);
    expect(inboxDeletes()).toHaveLength(0);
    expect(noteId).toBeNull();
    expect(result.current.inboxCount).toBe(1);
  });

  it('refuses to import without a DEK, even when a legacy key is passed, and keeps the inbox row', async () => {
    const [legacyKey, legacySalt] = await legacyArgs();
    const { result } = await renderInbox({ dek: null, keyId: null });

    let noteId: string | null = 'not-called';
    await act(async () => {
      noteId = await result.current.processSingleItem(INBOX_ROW.id, legacyKey, legacySalt);
    });

    expect(noteId).toBeNull();
    expect(noteWrites()).toHaveLength(0);
    expect(inboxDeletes()).toHaveLength(0);
    expect(result.current.inboxCount).toBe(1);
  });

  it('a handler captured before unlock uses the DEK that arrives later', async () => {
    // NotificationDropdown keeps the handler across a wait of up to 15 s for the key.
    const dek = await generateDek();
    const { result, rerender } = renderHook(
      (keys: { dek: CryptoKey | null; keyId: string | null }) => useTelegramInbox(keys),
      { initialProps: { dek: null, keyId: null } },
    );
    await waitFor(() => expect(result.current.inboxCount).toBe(1));
    const capturedBeforeUnlock = result.current.processSingleItem;

    rerender({ dek, keyId: KEY_ID });

    let noteId: string | null = null;
    await act(async () => {
      noteId = await capturedBeforeUnlock(INBOX_ROW.id);
    });

    expect(noteWrites()).toHaveLength(1);
    expect(await decryptV3(String(noteWrites()[0].body.data?.title), dek)).toBe('Beli kopi');
    expect(inboxDeletes()).toHaveLength(1);
    expect(noteId).not.toBeNull();
  });

  it('a retry after "saved, but the inbox delete failed" keeps one note and then clears the row', async () => {
    // A server-side notes table: INSERT conflicts on an existing id the way /api/db does
    // (409 "Record already exists"), while upsert silently replaces the row.
    const notesById = new Map<string, Record<string, unknown>>();
    let failNextInboxDelete = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const raw = String(init?.body ?? '');
        const body = JSON.parse(raw) as DbBody;
        dbCalls.push({ raw, body });
        if (body.table === 'telegram_inbox' && body.action === 'select') return jsonResponse([INBOX_ROW]);
        if (isNotesWrite(body)) {
          const row = body.data as Record<string, unknown>;
          const id = String(row.id);
          if (body.action === 'insert' && notesById.has(id)) {
            return jsonResponse({ error: 'Record already exists', details: 'UNIQUE constraint failed: notes.id' }, 409);
          }
          notesById.set(id, row);
          return jsonResponse([row]);
        }
        if (isInboxDelete(body)) {
          if (failNextInboxDelete) {
            failNextInboxDelete = false;
            return jsonResponse({ error: 'D1 tidak tersedia' }, 500);
          }
          return jsonResponse([]);
        }
        return jsonResponse([]);
      }),
    );

    const dek = await generateDek();
    const { result } = await renderInbox({ dek, keyId: KEY_ID });

    let firstId: string | null = null;
    await act(async () => {
      firstId = await result.current.processSingleItem(INBOX_ROW.id);
    });
    expect(notesById.size).toBe(1);
    const firstTitle = [...notesById.values()][0].title;

    let retryId: string | null = null;
    await act(async () => {
      retryId = await result.current.processSingleItem(INBOX_ROW.id);
    });

    expect(notesById.size).toBe(1);
    // The note saved first is kept as it was, not replaced by a re-encrypted copy.
    expect([...notesById.values()][0].title).toBe(firstTitle);
    expect(retryId).not.toBeNull();
    expect(retryId).toBe(firstId);
    expect(inboxDeletes()).toHaveLength(2);
  });
});
