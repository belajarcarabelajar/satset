import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { MemoryRouter } from 'react-router';
import { b64u, fingerprint, parsePairing, unb64u } from '@satset/core';
import vector from '../../../../../../packages/core/test/vector.json';
import { E2eeContext, type E2eeValue } from '@/hooks/useE2ee';
import { generateDek } from '@/lib/e2ee/keys';
import { AgentPairingCard } from '../AgentPairingCard';

expect.extend(matchers);

const USER_ID = 'user-agent-1';
const P256 = { name: 'ECDH', namedCurve: 'P-256' } as const;

const b64 = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes));
const fromB64 = (text: string): Uint8Array => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

type Row = Record<string, unknown>;
interface Call {
  table?: string;
  action: string;
  data?: Row | null;
}

let dek: CryptoKey;
let vectorRow: Row;
const vectorPub = (): Uint8Array =>
  new Uint8Array([4, ...unb64u(vector.recipientPrivateJwk.x), ...unb64u(vector.recipientPrivateJwk.y)]);

beforeAll(async () => {
  dek = await generateDek();
  // A stored inbox key built with plain WebCrypto from the spike vector, so the expected fingerprint is independent.
  const key = await crypto.subtle.importKey('jwk', vector.recipientPrivateJwk, P256, true, ['deriveBits']);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', key));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, pkcs8));
  vectorRow = {
    user_id: USER_ID,
    key_id: 'k1',
    inbox_public_key: b64u(vectorPub()),
    inbox_private_key_enc: `${b64(iv)}.${b64(ct)}`,
    inbox_key_id: 'ik-vector',
    inbox_key_created_at: '2026-11-28T00:00:00.000Z',
  };
});

/** Stands in for /api/db, the only network boundary the api client talks to. */
const fakeServer = (opts: { row: Row; pending: number }) => {
  const calls: Call[] = [];
  const bodies: string[] = [];
  let row = { ...opts.row };
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const raw = String(init?.body ?? '');
      bodies.push(raw);
      if (url !== '/api/db') return new Response('not found', { status: 404 });
      const body = JSON.parse(raw || '{}') as Call;
      calls.push(body);
      if (body.table === 'user_keys' && body.action === 'select') return json([row]);
      if (body.table === 'user_keys' && body.action === 'update') {
        row = { ...row, ...(body.data ?? {}) };
        return json([]);
      }
      if (body.table === 'agent_inbox' && body.action === 'count') return json(opts.pending);
      if (body.table === 'api_keys' && body.action === 'select') return json([]);
      if (body.table === 'api_keys' && body.action === 'insert') return json([]);
      return new Response(JSON.stringify({ error: 'unexpected' }), { status: 403 });
    }),
  );
  return {
    calls,
    bodies,
    row: () => row,
    // Another tab writing the row after this tab rendered.
    setRow: (next: Row) => {
      row = { ...next };
    },
  };
};

/** A stored inbox key for a fresh keypair, built with plain WebCrypto like vectorRow. */
const otherStoredKey = async (keyId: string): Promise<{ row: Row; pub: Uint8Array }> => {
  const pair = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair;
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, dek, pkcs8));
  return {
    pub,
    row: {
      user_id: USER_ID,
      key_id: 'k1',
      inbox_public_key: b64u(pub),
      inbox_private_key_enc: `${b64(iv)}.${b64(ct)}`,
      inbox_key_id: keyId,
      inbox_key_created_at: '2026-11-28T01:00:00.000Z',
    },
  };
};

const writes = (calls: Call[]) => calls.filter((c) => ['insert', 'update', 'upsert', 'delete'].includes(c.action));

const e2ee = (over: Partial<E2eeValue>): E2eeValue => ({
  status: 'ready',
  dek,
  keyId: 'k1',
  loadError: null,
  migration: null,
  setup: vi.fn(),
  unlock: vi.fn(),
  recover: vi.fn(),
  changePassphrase: vi.fn(),
  retry: vi.fn(),
  ...over,
});

const renderCard = (value: E2eeValue, hasPlanAccess = true) =>
  render(
    <MemoryRouter>
      <E2eeContext.Provider value={value}>
        <AgentPairingCard hasPlanAccess={hasPlanAccess} />
      </E2eeContext.Provider>
    </MemoryRouter>,
  );

const settle = () => act(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
});

const writeText = vi.fn();
const noKeyRow: Row = { user_id: USER_ID, key_id: 'k1', inbox_public_key: null, inbox_private_key_enc: null, inbox_key_id: null, inbox_key_created_at: null };

beforeEach(() => {
  localStorage.setItem('satset-session', JSON.stringify({ access_token: 'session-token', user: { id: USER_ID } }));
  writeText.mockReset();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('AgentPairingCard', () => {
  it('locked: asks to unlock and creates nothing', async () => {
    const server = fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({ status: 'locked', dek: null, keyId: null }));
    await settle();
    expect(screen.getByText(/Buka kunci catatan Anda dulu/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hubungkan agen/i })).not.toBeInTheDocument();
    expect(writes(server.calls)).toEqual([]);
  });

  it('locked: links to the Agen AI guide', async () => {
    fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({ status: 'locked', dek: null, keyId: null }));
    await settle();
    expect(screen.getByRole('link', { name: /Panduan Agen AI/i })).toHaveAttribute('href', '/panduan/agen-ai');
  });

  it('Free plan: shows the upgrade paywall and creates nothing', async () => {
    const server = fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({}), false);
    await settle();
    expect(screen.getByRole('button', { name: /Upgrade ke Pro/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hubungkan agen/i })).not.toBeInTheDocument();
    expect(writes(server.calls)).toEqual([]);
  });

  it('ready: an existing key shows its fingerprint before any pairing', async () => {
    fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    expect(await screen.findByText(await fingerprint(vectorPub()))).toBeInTheDocument();
  });

  it('ready: first pairing creates and stores the inbox key, mints an Agent API key, and shows the pairing string once', async () => {
    const server = fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({}));
    const button = await screen.findByRole('button', { name: /Hubungkan agen/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);

    const dialog = await screen.findByRole('dialog', {}, { timeout: 5000 });
    expect(dialog).toHaveTextContent(/rahasia/i);

    const stored = server.calls.find((c) => c.table === 'user_keys' && c.action === 'update')?.data as Row;
    expect(Object.keys(stored).sort()).toEqual(
      ['inbox_key_created_at', 'inbox_key_id', 'inbox_private_key_enc', 'inbox_public_key'],
    );
    const minted = server.calls.find((c) => c.table === 'api_keys' && c.action === 'insert')?.data as Row;
    expect(minted.name).toBe('Agent');

    const shown = screen.getByTestId('pairing-string').textContent ?? '';
    const pairing = parsePairing(shown);
    expect(pairing.base_url).toBe(window.location.origin);
    expect(pairing.inbox_pub).toBe(stored.inbox_public_key);
    expect(pairing.inbox_key_id).toBe(stored.inbox_key_id);
    const fp = await fingerprint(unb64u(String(stored.inbox_public_key)));
    expect(screen.getAllByText(fp).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Salin string pairing/i }));
    expect(writeText).toHaveBeenCalledWith(shown);

    fireEvent.click(screen.getByRole('button', { name: /Selesai/i }));
    await waitFor(() => expect(screen.queryByTestId('pairing-string')).not.toBeInTheDocument());
    expect(document.body.textContent).not.toContain(shown);
    expect(screen.getByText(fp)).toBeInTheDocument();
  });

  it('the pairing string carries the expires_at the API key was created with', async () => {
    const server = fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    const button = await screen.findByRole('button', { name: /Hubungkan agen/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    const minted = server.calls.find((c) => c.table === 'api_keys' && c.action === 'insert')?.data as Row;
    expect(typeof minted.expires_at).toBe('string');
    const pairing = parsePairing(screen.getByTestId('pairing-string').textContent ?? '');
    expect(pairing.expires_at).toBe(minted.expires_at);
  });

  it('pairing reloads the inbox key first: a key another tab created is reused, not overwritten', async () => {
    const server = fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({}));
    const button = await screen.findByRole('button', { name: /Hubungkan agen/i });
    await waitFor(() => expect(button).toBeEnabled());
    expect(screen.getByText(/Belum ada kunci inbox/i)).toBeInTheDocument();

    const other = await otherStoredKey('ik-other-tab');
    server.setRow(other.row);
    fireEvent.click(button);
    await screen.findByRole('dialog', {}, { timeout: 5000 });

    expect(server.calls.some((c) => c.table === 'user_keys' && c.action === 'update')).toBe(false);
    const pairing = parsePairing(screen.getByTestId('pairing-string').textContent ?? '');
    expect(pairing.inbox_key_id).toBe('ik-other-tab');
    expect(pairing.inbox_pub).toBe(other.row.inbox_public_key);
    expect(screen.getAllByText(await fingerprint(other.pub)).length).toBeGreaterThan(0);
  });

  it('rotation reloads the inbox key first: a key another tab rotated is shown, not rotated again', async () => {
    const server = fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    const oldFp = await fingerprint(vectorPub());
    expect(await screen.findByText(oldFp)).toBeInTheDocument();
    const rotate = await screen.findByRole('button', { name: /Ganti kunci inbox/i });
    await waitFor(() => expect(rotate).toBeEnabled());

    const other = await otherStoredKey('ik-other-tab');
    server.setRow(other.row);
    fireEvent.click(rotate);

    expect(await screen.findByText(await fingerprint(other.pub), {}, { timeout: 5000 })).toBeInTheDocument();
    await settle();
    expect(server.calls.some((c) => c.table === 'user_keys' && c.action === 'update')).toBe(false);
    expect(screen.queryByText(oldFp)).not.toBeInTheDocument();
    expect(server.row().inbox_key_id).toBe('ik-other-tab');
  });

  it('rotation still replaces the key when the reloaded state is unchanged', async () => {
    const server = fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    const rotate = await screen.findByRole('button', { name: /Ganti kunci inbox/i });
    await waitFor(() => expect(rotate).toBeEnabled());
    fireEvent.click(rotate);
    await waitFor(() => expect(server.calls.some((c) => c.table === 'user_keys' && c.action === 'update')).toBe(true), {
      timeout: 5000,
    });
    expect(server.row().inbox_key_id).not.toBe('ik-vector');
  });

  it('says agent notes wait in the agent inbox and are imported from the notification bell', async () => {
    fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    await settle();
    expect(screen.getByText(/menunggu di inbox agen/i)).toHaveTextContent(/lonceng notifikasi/i);
    expect(document.body.textContent).not.toMatch(/berikutnya/i);
  });

  it('no request body carries private key material', async () => {
    const server = fakeServer({ row: noKeyRow, pending: 0 });
    renderCard(e2ee({}));
    const button = await screen.findByRole('button', { name: /Hubungkan agen/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await screen.findByRole('dialog', {}, { timeout: 5000 });

    const enc = String(server.row().inbox_private_key_enc);
    const [iv, ct] = enc.split('.');
    const pkcs8 = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) as BufferSource }, dek, fromB64(ct) as BufferSource),
    );
    const key = await crypto.subtle.importKey('pkcs8', pkcs8 as BufferSource, P256, true, ['deriveBits']);
    const jwk = await crypto.subtle.exportKey('jwk', key);
    expect(jwk.d).toBeTruthy();
    for (const body of server.bodies) {
      expect(body).not.toContain(jwk.d);
      expect(body).not.toContain(b64(pkcs8));
      expect(body).not.toContain(b64u(pkcs8));
      expect(body).not.toMatch(/"d"\s*:/);
    }
  });

  it('existing key: pairing reuses it and writes no new inbox key', async () => {
    const server = fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    const button = await screen.findByRole('button', { name: /Hubungkan agen/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await screen.findByRole('dialog', {}, { timeout: 5000 });
    const pairing = parsePairing(screen.getByTestId('pairing-string').textContent ?? '');
    expect(pairing.inbox_pub).toBe(vectorRow.inbox_public_key);
    expect(pairing.inbox_key_id).toBe('ik-vector');
    expect(server.calls.some((c) => c.table === 'user_keys' && c.action === 'update')).toBe(false);
  });

  it('mismatch: warns, offers no pairing and mints no API key', async () => {
    const attacker = (await crypto.subtle.generateKey(P256, true, ['deriveBits'])) as CryptoKeyPair;
    const attackerPub = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', attacker.publicKey)));
    const server = fakeServer({ row: { ...vectorRow, inbox_public_key: attackerPub }, pending: 0 });
    renderCard(e2ee({}));
    expect(await screen.findByText(/tidak cocok/i)).toBeInTheDocument();
    const button = screen.queryByRole('button', { name: /Hubungkan agen/i });
    if (button) {
      expect(button).toBeDisabled();
      fireEvent.click(button);
    }
    await settle();
    expect(screen.queryByTestId('pairing-string')).not.toBeInTheDocument();
    expect(server.calls.some((c) => c.table === 'api_keys' && c.action === 'insert')).toBe(false);
  });

  it('rotation is disabled with an explanation while the agent inbox has items', async () => {
    fakeServer({ row: vectorRow, pending: 3 });
    renderCard(e2ee({}));
    expect(await screen.findByText(/3 catatan/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ganti kunci inbox/i })).toBeDisabled();
  });

  it('rotation is enabled when the agent inbox is empty', async () => {
    fakeServer({ row: vectorRow, pending: 0 });
    renderCard(e2ee({}));
    const rotate = await screen.findByRole('button', { name: /Ganti kunci inbox/i });
    await waitFor(() => expect(rotate).toBeEnabled());
  });
});
