import { render, renderHook, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { MemoryRouter } from 'react-router';
import { Toaster } from 'sonner';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { E2eeGate } from '../E2eeGate';
import { useE2ee } from '@/hooks/useE2ee';
import { useSupabaseNotes } from '@/hooks/useSupabaseNotes';
import { useEncryption } from '@/hooks/useEncryption';
import type { Note } from '@/hooks/useNotes';
import type { Notification } from '@/hooks/useNotifications';
import { useNoteContent } from '@/components/note-editor/useNoteContent';
import NotificationDropdown from '@/components/notifications/NotificationDropdown';
import { TELEGRAM_IMPORT_LOCKED_MESSAGE } from '@/api/telegramApi';
import { createKeyStore, type KeyStoreBackend } from '@/lib/e2ee/keyStore';
import type { LocalMigrationStore } from '@/lib/e2ee/migrateNotes';
import type { LocalNote, SyncQueueItem } from '@/lib/db';
import { saveDraft } from '@/lib/noteDraftStorage';
import { encryptText } from '@/lib/encryption';
import {
  generateDek,
  wrapDek,
  unwrapDek,
  kekFromRecovery,
  newRecoveryKey,
  encryptV3,
  decryptV3,
  isV3,
} from '@/lib/e2ee/keys';

expect.extend(matchers);

const USER_ID = 'user-1';
const KEY_ID = 'key-1';
const SLOW = { timeout: 30_000 };
const TEST_TIMEOUT = 90_000;

// The DEK comes from the key store, so the wrapped values are never unwrapped here.
const READY_ROW = {
  user_id: USER_ID,
  wrapped_dek_pass: 'tidak-dipakai',
  pass_salt: btoa('0123456789abcdef'),
  kdf: 'PBKDF2-SHA256',
  kdf_iterations: 600000,
  wrapped_dek_recovery: 'tidak-dipakai',
  key_id: KEY_ID,
  migrated_at: '2026-11-09T00:00:00.000Z',
};

const INBOX_ROW = {
  id: 'inbox-1',
  user_id: USER_ID,
  chat_id: 1,
  message_text: 'Beli kopi\nDua bungkus arabika',
  telegram_message_id: null,
  processed: false,
  created_at: '2026-11-09T00:00:00.000Z',
};

let dek: CryptoKey;
beforeAll(async () => {
  // The key store only accepts a non-extractable DEK, the shape unwrapDek returns.
  const kek = await kekFromRecovery(newRecoveryKey().bytes);
  dek = await unwrapDek(await wrapDek(await generateDek(), kek), kek);
});

interface DbCall {
  raw: string;
  table?: string;
  action?: string;
}

/** Stands in for /api/db, the only network boundary the client shim talks to. */
const fakeServer = (opts: { row?: Record<string, unknown> | null; notes?: Record<string, unknown>[] } = {}) => {
  const calls: DbCall[] = [];
  const row = opts.row === undefined ? READY_ROW : opts.row;
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      const raw = String(init?.body ?? '{}');
      const body = JSON.parse(raw) as { table?: string; action?: string };
      calls.push({ raw, table: body.table, action: body.action });
      if (body.action === 'rpc') return json({ ok: true });
      if (body.table === 'user_keys') return json(row ? [row] : []);
      if (body.table === 'profiles') return json(body.action === 'select' ? [{ encryption_salt: null }] : []);
      if (body.table === 'notes' && body.action === 'select') return json(opts.notes ?? []);
      if (body.table === 'telegram_inbox' && body.action === 'select') return json([INBOX_ROW]);
      return json([]);
    }),
  );
  return calls;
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

const emptyLocal = (): LocalMigrationStore => ({
  listUnsynced: async () => [],
  saveLocal: async () => {},
  listQueue: async () => [],
  saveQueueItem: async () => {},
});

const v3Blobs = (raw: string): string[] => raw.match(/v3\|[^"\\]+/g) ?? [];

const errorToasts = () => document.querySelectorAll('[data-sonner-toast][data-type="error"]');

beforeEach(() => {
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'token-1', user: { id: USER_ID, email: 'iwan@example.com' } }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
});

const NoteList = () => {
  const { notes } = useSupabaseNotes();
  return (
    <ul>
      {notes.map((n) => (
        <li key={n.id}>{n.title}</li>
      ))}
    </ul>
  );
};

const Editor = ({ note }: { note: Note }) => {
  const { content, setContent } = useNoteContent({ note, onUpdateNote: async () => false });
  return <textarea aria-label="Isi catatan" value={content} onChange={(e) => setContent(e.target.value)} />;
};

const editorNote = (id: string): Note =>
  ({ id, title: 'Judul', content: 'isi awal', timestamp: 1, pinned: false, labels: [] }) as unknown as Note;

const telegramNotification: Notification = {
  id: 'notif-1',
  user_id: USER_ID,
  type: 'telegram',
  title: 'Pesan Telegram baru',
  body: null,
  reference_type: 'telegram_inbox',
  reference_id: 'inbox-1',
  is_read: false,
  created_at: '2026-11-09T00:00:00.000Z',
};

const Dropdown = () => (
  <NotificationDropdown
    notifications={[telegramNotification]}
    onMarkAsRead={async () => {}}
    onMarkAllAsRead={async () => {}}
    onDismiss={async () => {}}
    updateNotificationReference={async () => {}}
    onClose={() => {}}
  />
);

describe('E2EE key wiring in the running app', () => {
  it(
    'shows a v3 note decrypted in the note list',
    async () => {
      fakeServer({
        notes: [
          {
            id: 'note-v3',
            title: await encryptV3('Belanja kopi', dek, KEY_ID),
            timestamp: 1,
            pinned: false,
            labels: [],
            archived: false,
            encrypted: true,
          },
        ],
      });
      render(
        <QueryClientProvider client={new QueryClient()}>
          <E2eeGate keyStore={await storeWithDek()} localStore={emptyLocal}>
            <NoteList />
          </E2eeGate>
        </QueryClientProvider>,
      );
      expect(await screen.findByText('Belanja kopi', {}, SLOW)).toBeInTheDocument();
    },
    TEST_TIMEOUT,
  );

  it(
    'stores an editor draft as v3 on each edit',
    async () => {
      fakeServer();
      render(
        <E2eeGate keyStore={await storeWithDek()} localStore={emptyLocal}>
          <Editor note={editorNote('note-draft-a')} />
        </E2eeGate>,
      );
      fireEvent.change(await screen.findByLabelText('Isi catatan', {}, SLOW), { target: { value: 'rahasia baru' } });
      await waitFor(async () => {
        const raw = localStorage.getItem('note-draft-note-draft-a') ?? '';
        const draft = JSON.parse(raw || '{}') as { title?: string; content?: string };
        expect(raw).not.toContain('rahasia baru');
        expect(isV3(draft.content ?? '')).toBe(true);
        expect(await decryptV3(draft.content ?? '', dek)).toBe('rahasia baru');
      }, SLOW);
    },
    TEST_TIMEOUT,
  );

  it(
    'restores a newer v3 draft when the note opens',
    async () => {
      fakeServer();
      await saveDraft('note-draft-b', 'Judul', 'draf tersimpan', { dek, keyId: KEY_ID });
      render(
        <E2eeGate keyStore={await storeWithDek()} localStore={emptyLocal}>
          <Editor note={editorNote('note-draft-b')} />
        </E2eeGate>,
      );
      await waitFor(() => expect(screen.getByLabelText('Isi catatan')).toHaveValue('draf tersimpan'), SLOW);
    },
    TEST_TIMEOUT,
  );

  it(
    'imports a Telegram message with the DEK and shows no error toast',
    async () => {
      const calls = fakeServer();
      render(
        <MemoryRouter>
          <E2eeGate keyStore={await storeWithDek()} localStore={emptyLocal}>
            <Dropdown />
          </E2eeGate>
          <Toaster />
        </MemoryRouter>,
      );
      fireEvent.click(await screen.findByText('Pesan Telegram baru', {}, SLOW));
      await waitFor(async () => {
        const write = calls.find((c) => c.table === 'notes' && (c.action === 'insert' || c.action === 'upsert'));
        expect(write).toBeDefined();
        expect(write?.raw).not.toContain('Beli kopi');
        const plain = await Promise.all(v3Blobs(write?.raw ?? '').map((blob) => decryptV3(blob, dek)));
        expect(plain).toContain('Beli kopi');
      }, SLOW);
      expect(errorToasts()).toHaveLength(0);
    },
    TEST_TIMEOUT,
  );

  it(
    'shows one toast, not two contradicting ones, when the import has no DEK',
    async () => {
      fakeServer();
      render(
        <MemoryRouter>
          <Dropdown />
          <Toaster />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByText('Pesan Telegram baru'));
      await waitFor(() => expect(errorToasts().length).toBeGreaterThan(0), SLOW);
      await new Promise((resolve) => setTimeout(resolve, 1000));
      expect(errorToasts()).toHaveLength(1);
      expect(errorToasts()[0]).toHaveTextContent(TELEGRAM_IMPORT_LOCKED_MESSAGE);
    },
    TEST_TIMEOUT,
  );

  it(
    'never writes an encryption salt from useEncryption',
    async () => {
      const calls = fakeServer();
      const session = { user: { id: USER_ID, email: 'iwan@example.com' } } as unknown as Session;
      const { result } = renderHook(() => useEncryption(session));
      await waitFor(() => expect(result.current.isKeyReady).toBe(true), SLOW);
      expect(calls.filter((c) => c.table === 'profiles' && c.action !== 'select')).toEqual([]);
    },
    TEST_TIMEOUT,
  );

  it(
    'removes the decrypted notes cache when this device holds no DEK',
    async () => {
      fakeServer();
      sessionStorage.setItem(`notes_cache_${USER_ID}`, JSON.stringify([{ id: 'n', title: 'rahasia' }]));
      sessionStorage.setItem(`notes_cache_ts_${USER_ID}`, String(Date.now()));
      render(
        <E2eeGate keyStore={createKeyStore(mapBackend())} localStore={emptyLocal}>
          <NoteList />
        </E2eeGate>,
      );
      expect(await screen.findByRole('heading', { name: 'Buka kunci catatan' }, SLOW)).toBeInTheDocument();
      expect(sessionStorage.getItem(`notes_cache_${USER_ID}`)).toBeNull();
    },
    TEST_TIMEOUT,
  );

  it(
    'migrates local legacy items before showing notes and marks the ones no key opens as failed',
    async () => {
      fakeServer();
      const otherKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const legacyBlob = await encryptText('catatan lama', otherKey, crypto.getRandomValues(new Uint8Array(16)));
      const savedLocal: LocalNote[] = [];
      const savedQueue: SyncQueueItem[] = [];
      const local: LocalMigrationStore = {
        listUnsynced: async () => [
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
        saveLocal: async (note) => {
          savedLocal.push(note);
        },
        listQueue: async () => [
          {
            id: 7,
            operation: 'update',
            note_id: 'local-legacy',
            user_id: USER_ID,
            payload: { title: legacyBlob, content: legacyBlob, encrypted: true },
            created_at: 1,
            retries: 0,
          },
        ],
        saveQueueItem: async (item) => {
          savedQueue.push(item);
        },
      };
      const Probe = () => {
        const { migration } = useE2ee();
        return <p>{`Isi catatan gagal: ${migration?.failed.join(',') ?? '-'}`}</p>;
      };
      render(
        <E2eeGate keyStore={await storeWithDek()} localStore={() => local}>
          <Probe />
        </E2eeGate>,
      );
      expect(await screen.findByText('Isi catatan gagal: local-legacy', {}, SLOW)).toBeInTheDocument();
      expect(savedLocal).toHaveLength(1);
      expect(isV3(savedLocal[0].title)).toBe(true);
      expect(savedQueue).toHaveLength(1);
      expect(savedQueue[0].failed_at).toEqual(expect.any(Number));
      expect(savedQueue[0].payload.title).toBe(legacyBlob);
    },
    TEST_TIMEOUT,
  );
});
