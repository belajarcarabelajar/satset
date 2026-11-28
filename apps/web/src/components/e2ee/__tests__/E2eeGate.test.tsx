import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { E2eeGate } from '../E2eeGate';
import { useE2ee } from '@/hooks/useE2ee';
import { createKeyStore, type KeyStoreBackend } from '@/lib/e2ee/keyStore';
import type { LocalMigrationStore } from '@/lib/e2ee/migrateNotes';
import { encryptText } from '@/lib/encryption';
import {
  generateDek,
  wrapDek,
  unwrapDek,
  kekFromPassphrase,
  kekFromRecovery,
  newRecoveryKey,
  parseRecoveryKey,
  encryptV3,
  decryptV3,
} from '@/lib/e2ee/keys';

expect.extend(matchers);

const USER_ID = 'user-1';
const PASS = 'kuda-lari-kencang-42';
const NEW_PASS = 'gajah-tidur-siang-77';
const SLOW = { timeout: 30_000 };
const TEST_TIMEOUT = 90_000;

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

type Row = Record<string, unknown>;
interface Fixture {
  row: Row;
  passKek: CryptoKey;
  recoveryDisplay: string;
  sample: string;
}
let fixture: Fixture;

beforeAll(async () => {
  const dek = await generateDek();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passKek = await kekFromPassphrase(PASS, salt);
  const recovery = newRecoveryKey();
  fixture = {
    row: {
      user_id: USER_ID,
      wrapped_dek_pass: await wrapDek(dek, passKek),
      pass_salt: b64(salt),
      kdf: 'PBKDF2-SHA256',
      kdf_iterations: 600000,
      wrapped_dek_recovery: await wrapDek(dek, await kekFromRecovery(recovery.bytes)),
      key_id: 'key-1',
      migrated_at: '2026-11-09T00:00:00.000Z',
    },
    passKek,
    recoveryDisplay: recovery.display,
    sample: await encryptV3('catatan lama', dek, 'key-1'),
  };
}, TEST_TIMEOUT);

interface Call {
  table?: string;
  action: string;
  fn?: string;
  data?: Row;
}

/** Stands in for /api/db, the only network boundary the shim talks to. */
const fakeServer = (initialRow: Row | null) => {
  const calls: Call[] = [];
  let row = initialRow;
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Call;
      calls.push(body);
      if (body.action === 'rpc') return json({ ok: true });
      if (body.table === 'user_keys') {
        if (body.action === 'insert') row = { ...body.data, migrated_at: null };
        if (body.action === 'update') row = { ...row, ...body.data };
        return json(row ? [row] : []);
      }
      if (body.table === 'profiles') return json([{ encryption_salt: null }]);
      return json([]);
    }),
  );
  return { calls, writes: (action: string) => calls.filter((c) => c.table === 'user_keys' && c.action === action) };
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

const emptyLocal = (): LocalMigrationStore => ({
  listUnsynced: async () => [],
  saveLocal: async () => {},
  listQueue: async () => [],
  saveQueueItem: async () => {},
});

const Probe = () => {
  const { status, keyId, dek } = useE2ee();
  return <p>{`Isi catatan: ${status} ${keyId ?? '-'} ${dek ? 'dek' : 'tanpa-dek'}`}</p>;
};

const renderGate = (keyStore: ReturnType<typeof createKeyStore>) =>
  render(
    <E2eeGate keyStore={keyStore} localStore={emptyLocal}>
      <Probe />
    </E2eeGate>,
  );

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

const confirmShownRecoveryKey = async (): Promise<string> => {
  const display = (await screen.findByTestId('recovery-key', {}, SLOW)).textContent ?? '';
  expect(display).toMatch(/^([A-Z2-7]{4}-){12}[A-Z2-7]{4}$/);
  expect(screen.getByRole('button', { name: 'Salin' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Unduh' })).toBeInTheDocument();
  const lastGroup = display.split('-').pop() ?? '';
  const done = screen.getByRole('button', { name: 'Saya sudah menyimpannya' });
  type('Ketik grup terakhir kunci pemulihan', lastGroup === 'AAAA' ? 'BBBB' : 'AAAA');
  expect(done).toBeDisabled();
  type('Ketik grup terakhir kunci pemulihan', lastGroup.toLowerCase());
  expect(done).toBeEnabled();
  return display;
};

beforeEach(() => {
  localStorage.setItem(
    'satset-session',
    JSON.stringify({ access_token: 'token-1', user: { id: USER_ID, email: 'iwan@example.com' } }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('E2eeGate', () => {
  it('asks a user without user_keys to create a passphrase and hides the notes', async () => {
    fakeServer(null);
    renderGate(createKeyStore(mapBackend()));
    expect(await screen.findByRole('heading', { name: 'Buat passphrase enkripsi' })).toBeInTheDocument();
    expect(screen.queryByText(/Isi catatan/)).toBeNull();
  });

  it('asks for the passphrase when the row exists but this device has no DEK', async () => {
    fakeServer(fixture.row);
    renderGate(createKeyStore(mapBackend()));
    expect(await screen.findByRole('heading', { name: 'Buka kunci catatan' })).toBeInTheDocument();
    expect(screen.queryByText(/Isi catatan/)).toBeNull();
  });

  it('shows the notes with the stored DEK once migration is done, without asking anything', async () => {
    const server = fakeServer(fixture.row);
    const keyStore = createKeyStore(mapBackend());
    await keyStore.put(USER_ID, await unwrapDek(String(fixture.row.wrapped_dek_pass), fixture.passKek));
    renderGate(keyStore);
    expect(await screen.findByText('Isi catatan: ready key-1 dek')).toBeInTheDocument();
    expect(screen.queryByRole('heading')).toBeNull();
    expect(server.calls.some((c) => c.action === 'rpc')).toBe(false);
  });

  it(
    'in ready state shows the notes together with a banner naming the local notes no key opens',
    async () => {
      fakeServer(fixture.row);
      const keyStore = createKeyStore(mapBackend());
      await keyStore.put(USER_ID, await unwrapDek(String(fixture.row.wrapped_dek_pass), fixture.passKek));
      const otherKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const legacyBlob = await encryptText('catatan lama', otherKey, crypto.getRandomValues(new Uint8Array(16)));
      const local: LocalMigrationStore = {
        ...emptyLocal(),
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
      };
      render(
        <E2eeGate keyStore={keyStore} localStore={() => local}>
          <Probe />
        </E2eeGate>,
      );
      expect(await screen.findByText('Isi catatan: ready key-1 dek', {}, SLOW)).toBeInTheDocument();
      const banner = screen.getByRole('status');
      expect(banner).toHaveTextContent('local-legacy');
      expect(banner).toHaveTextContent('tidak bisa dibuka dengan kunci lama');
      // Nothing is being re-encrypted any more once the state is ready.
      expect(banner).not.toHaveTextContent('Mengenkripsi ulang');
    },
    TEST_TIMEOUT,
  );

  it(
    'setup rejects a short passphrase, then writes the row only after the last recovery group is typed',
    async () => {
      const server = fakeServer(null);
      const keyStore = createKeyStore(mapBackend());
      renderGate(keyStore);
      await screen.findByRole('heading', { name: 'Buat passphrase enkripsi' });

      type('Passphrase', 'pendek');
      type('Ulangi passphrase', 'pendek');
      fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
      expect(await screen.findByText('Passphrase minimal 12 karakter.')).toBeInTheDocument();

      type('Passphrase', PASS);
      type('Ulangi passphrase', PASS);
      fireEvent.click(screen.getByRole('button', { name: 'Lanjut' }));
      const display = await confirmShownRecoveryKey();
      expect(server.writes('insert')).toHaveLength(0);

      fireEvent.click(screen.getByRole('button', { name: 'Saya sudah menyimpannya' }));
      expect(await screen.findByText(/^Isi catatan: ready \S+ dek$/, {}, SLOW)).toBeInTheDocument();

      const [insert] = server.writes('insert');
      expect(insert.data).toMatchObject({ user_id: USER_ID, kdf: 'PBKDF2-SHA256', kdf_iterations: 600000 });
      expect(screen.getByText(`Isi catatan: ready ${String(insert.data?.key_id)} dek`)).toBeInTheDocument();
      expect(server.calls.some((c) => c.action === 'rpc' && c.fn === 'e2ee_complete_migration')).toBe(true);

      const stored = await keyStore.get(USER_ID);
      expect(stored?.extractable).toBe(false);
      const viaRecovery = await unwrapDek(
        String(insert.data?.wrapped_dek_recovery),
        await kekFromRecovery(parseRecoveryKey(display)),
      );
      const viaPass = await unwrapDek(
        String(insert.data?.wrapped_dek_pass),
        await kekFromPassphrase(PASS, fromB64(String(insert.data?.pass_salt))),
      );
      expect(await decryptV3(await encryptV3('rahasia', viaRecovery, 'k'), stored as CryptoKey)).toBe('rahasia');
      expect(await decryptV3(await encryptV3('rahasia', viaPass, 'k'), stored as CryptoKey)).toBe('rahasia');
    },
    TEST_TIMEOUT,
  );

  it(
    'a wrong passphrase shows an error, then the right one unlocks the same DEK',
    async () => {
      fakeServer(fixture.row);
      const keyStore = createKeyStore(mapBackend());
      renderGate(keyStore);
      await screen.findByRole('heading', { name: 'Buka kunci catatan' });

      type('Passphrase', 'ini-bukan-passphrase-nya');
      fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
      expect(await screen.findByText('Passphrase salah.', {}, SLOW)).toBeInTheDocument();
      expect(screen.queryByText(/Isi catatan/)).toBeNull();

      type('Passphrase', PASS);
      fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
      expect(await screen.findByText('Isi catatan: ready key-1 dek', {}, SLOW)).toBeInTheDocument();
      const stored = await keyStore.get(USER_ID);
      expect(await decryptV3(fixture.sample, stored as CryptoKey)).toBe('catatan lama');
    },
    TEST_TIMEOUT,
  );

  it(
    'three wrong passphrases offer recovery, which rejects a wrong key and then rewraps with a new recovery key',
    async () => {
      const server = fakeServer(fixture.row);
      renderGate(createKeyStore(mapBackend()));
      await screen.findByRole('heading', { name: 'Buka kunci catatan' });
      expect(screen.queryByRole('button', { name: 'Pakai kunci pemulihan' })).toBeNull();
      for (let i = 0; i < 3; i++) {
        type('Passphrase', `passphrase-keliru-${i}`);
        fireEvent.click(screen.getByRole('button', { name: 'Buka' }));
        await waitFor(() => expect(screen.getByRole('button', { name: 'Buka' })).toBeEnabled(), SLOW);
        expect(screen.getByText('Passphrase salah.')).toBeInTheDocument();
      }
      fireEvent.click(await screen.findByRole('button', { name: 'Pakai kunci pemulihan' }, SLOW));
      await screen.findByRole('heading', { name: 'Pulihkan akses' });

      type('Kunci pemulihan', newRecoveryKey().display);
      type('Passphrase baru', NEW_PASS);
      type('Ulangi passphrase baru', NEW_PASS);
      fireEvent.click(screen.getByRole('button', { name: 'Pulihkan' }));
      expect(await screen.findByText('Kunci pemulihan salah', {}, SLOW)).toBeInTheDocument();

      type('Kunci pemulihan', fixture.recoveryDisplay);
      fireEvent.click(screen.getByRole('button', { name: 'Pulihkan' }));
      const display = await confirmShownRecoveryKey();
      expect(display).not.toBe(fixture.recoveryDisplay);
      expect(server.writes('update')).toHaveLength(0);

      fireEvent.click(screen.getByRole('button', { name: 'Saya sudah menyimpannya' }));
      expect(await screen.findByText('Isi catatan: ready key-1 dek', {}, SLOW)).toBeInTheDocument();
      const [update] = server.writes('update');
      const viaNewRecovery = await unwrapDek(
        String(update.data?.wrapped_dek_recovery),
        await kekFromRecovery(parseRecoveryKey(display)),
      );
      expect(await decryptV3(fixture.sample, viaNewRecovery)).toBe('catatan lama');
      const viaNewPass = await unwrapDek(
        String(update.data?.wrapped_dek_pass),
        await kekFromPassphrase(NEW_PASS, fromB64(String(update.data?.pass_salt))),
      );
      expect(await decryptV3(fixture.sample, viaNewPass)).toBe('catatan lama');
    },
    TEST_TIMEOUT,
  );
});
