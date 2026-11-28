import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { b64u, seal, unb64u } from '@satset/core';
import { agentInboxApi, agentNoteId, importAgentInbox } from '@/api/agentInboxApi';
import { createInboxKey, type InboxKeyRow } from '@/lib/e2ee/inboxKey';
import { decryptV3, generateDek, isV3 } from '@/lib/e2ee/keys';

vi.setConfig({ testTimeout: 20_000 });

const USER_ID = 'user-agent-1';
const KEY_ID = 'dek-2026-11';

type DbBody = {
  table?: string;
  action?: string;
  data?: Record<string, unknown>;
  filters?: { col: string; op: string; val: unknown }[];
  orderBy?: { column: string; ascending: boolean }[] | null;
};
type InboxRow = { id: string; user_id: string; api_key_id: string; inbox_key_id: string; envelope: string; byte_size: number; created_at: string };

const jsonResponse = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: { get: (name: string) => (name.toLowerCase() === 'content-type' ? 'application/json' : null) },
  json: async () => body,
  text: async () => JSON.stringify(body),
});

let dbCalls: { raw: string; body: DbBody }[];
let inbox: Map<string, InboxRow>;
let notesById: Map<string, Record<string, unknown>>;
let insertFailure: { status: number; body: unknown } | null;
let deleteFailure: { status: number; body: unknown } | null;

const noteInserts = () => dbCalls.filter((c) => c.body.table === 'notes' && (c.body.action === 'insert' || c.body.action === 'upsert'));
const inboxDeletes = () => dbCalls.filter((c) => c.body.table === 'agent_inbox' && c.body.action === 'delete');
const idFilter = (b: DbBody) => b.filters?.find((f) => f.col === 'id')?.val;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('satset-session', JSON.stringify({ access_token: 'test-token', user: { id: USER_ID, email: 'agent@example.com' } }));
  dbCalls = [];
  inbox = new Map();
  notesById = new Map();
  insertFailure = null;
  deleteFailure = null;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/db') return jsonResponse({ error: `unexpected ${url}` }, 404);
      const raw = String(init?.body ?? '');
      const body = JSON.parse(raw) as DbBody;
      dbCalls.push({ raw, body });
      if (body.table === 'agent_inbox' && body.action === 'select') return jsonResponse([...inbox.values()]);
      if (body.table === 'notes' && body.action === 'insert') {
        if (insertFailure) return jsonResponse(insertFailure.body, insertFailure.status);
        const note = body.data as Record<string, unknown>;
        notesById.set(String(note.id), note);
        return jsonResponse([note]);
      }
      if (body.table === 'agent_inbox' && body.action === 'delete') {
        if (deleteFailure) return jsonResponse(deleteFailure.body, deleteFailure.status);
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

// Plaintext shape from the spec (Envelope, Plaintext).
const payload = (title: string, content: string, labels: string[]) =>
  JSON.stringify({ v: 1, title, content, labels, source: { client: 'mcp', harness: 'claude-code' }, created_at: '2026-11-28T08:00:00.000Z' });

const setup = async () => {
  const dek = await generateDek();
  const fields = await createInboxKey(dek);
  const row: InboxKeyRow = { ...fields };
  const pubRaw = unb64u(fields.inbox_public_key);
  return { dek, row, pubRaw, keys: { dek, keyId: KEY_ID } };
};

const put = async (id: string, pubRaw: Uint8Array, text: string, createdAt = '2026-11-28T08:00:00.000Z') => {
  const envelope = await seal(text, pubRaw);
  const item: InboxRow = { id, user_id: USER_ID, api_key_id: 'key-1', inbox_key_id: 'ik-1', envelope, byte_size: envelope.length, created_at: createdAt };
  inbox.set(id, item);
  return item;
};

describe('agentNoteId', () => {
  it('derives a UUID from the inbox item id in its own namespace', async () => {
    // Computed outside the code under test: SHA-256("satset-agent-inbox:agent-1"), first 16 bytes, v8 and RFC 9562 variant bits.
    expect(await agentNoteId('agent-1')).toBe('3c726c3b-1a33-88e2-be79-1aa2040547f4');
  });
});

describe('agentInboxApi', () => {
  it('lists own inbox rows oldest first', async () => {
    const { pubRaw } = await setup();
    await put('agent-1', pubRaw, payload('a', 'b', []));
    const { data, error } = await agentInboxApi.list();
    expect(error).toBeNull();
    expect((data ?? []).map((r) => r.id)).toEqual(['agent-1']);
    const select = dbCalls.find((c) => c.body.table === 'agent_inbox' && c.body.action === 'select');
    expect(select?.body.orderBy).toEqual([{ column: 'created_at', ascending: true }]);
  });

  it('discards one row by id', async () => {
    const { pubRaw } = await setup();
    await put('agent-7', pubRaw, payload('a', 'b', []));
    const { error } = await agentInboxApi.discard('agent-7');
    expect(error).toBeNull();
    expect(inboxDeletes()).toHaveLength(1);
    expect(idFilter(inboxDeletes()[0].body)).toBe('agent-7');
    expect(inbox.has('agent-7')).toBe(false);
  });
});

describe('importAgentInbox', () => {
  it('turns a sealed item into a v3 note with the original title, content and labels, then deletes the row', async () => {
    const { dek, row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Rapat Senin', 'Bahas roadmap API agen', ['Agent', 'Kerja']));

    const result = await importAgentInbox(keys, row);

    expect(result).toEqual({ imported: 1, failed: [] });
    expect(noteInserts()).toHaveLength(1);
    const saved = noteInserts()[0];
    const note = saved.body.data as Record<string, unknown>;
    expect(isV3(String(note.title))).toBe(true);
    expect(isV3(String(note.content))).toBe(true);
    expect(String(note.title).startsWith(`v3|${KEY_ID}|`)).toBe(true);
    expect(await decryptV3(String(note.title), dek)).toBe('Rapat Senin');
    expect(await decryptV3(String(note.content), dek)).toBe('Bahas roadmap API agen');
    expect(note.labels).toEqual(['Agent', 'Kerja']);
    expect(note.encrypted).toBe(true);
    expect(note.encryption_version).toBe('v3');
    expect(note.user_id).toBe(USER_ID);
    expect(note.id).toBe('3c726c3b-1a33-88e2-be79-1aa2040547f4');
    expect(saved.raw).not.toContain('Rapat');
    expect(saved.raw).not.toContain('roadmap');

    expect(inboxDeletes()).toHaveLength(1);
    expect(idFilter(inboxDeletes()[0].body)).toBe('agent-1');
    expect(dbCalls.indexOf(saved)).toBeLessThan(dbCalls.indexOf(inboxDeletes()[0]));
    expect(inbox.size).toBe(0);
  });

  it('imports and deletes nothing while locked or without an inbox key', async () => {
    const { dek, row, pubRaw } = await setup();
    await put('agent-1', pubRaw, payload('Rahasia', 'isi', ['Agent']));
    const cases: [{ dek: CryptoKey | null; keyId: string | null }, InboxKeyRow | null][] = [
      [{ dek: null, keyId: null }, row],
      [{ dek: null, keyId: KEY_ID }, row],
      [{ dek, keyId: null }, row],
      [{ dek, keyId: KEY_ID }, null],
      [{ dek, keyId: KEY_ID }, { ...row, inbox_private_key_enc: null }],
    ];
    for (const [keys, r] of cases) {
      const result = await importAgentInbox(keys, r);
      expect(result).toEqual({ imported: 0, failed: [] });
    }
    expect(noteInserts()).toHaveLength(0);
    expect(inboxDeletes()).toHaveLength(0);
    expect(inbox.size).toBe(1);
  });

  it('keeps the inbox row when the note write fails', async () => {
    const { row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Judul', 'Isi', ['Agent']));
    insertFailure = { status: 500, body: { error: 'D1 tidak tersedia' } };

    const result = await importAgentInbox(keys, row);

    expect(noteInserts()).toHaveLength(1);
    expect(inboxDeletes()).toHaveLength(0);
    expect(inbox.has('agent-1')).toBe(true);
    expect(result.imported).toBe(0);
    expect(result.failed).toEqual([{ id: 'agent-1', stage: 'insert', reason: expect.stringContaining('D1 tidak tersedia') }]);
  });

  it('counts "Record already exists" on insert as saved and deletes the row', async () => {
    const { row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Judul', 'Isi', ['Agent']));
    insertFailure = { status: 409, body: { error: 'Record already exists', details: 'UNIQUE constraint failed: notes.id' } };

    const result = await importAgentInbox(keys, row);

    expect(result).toEqual({ imported: 1, failed: [] });
    expect(inboxDeletes()).toHaveLength(1);
    expect(inbox.size).toBe(0);
  });

  it('reports a failed delete at stage delete and keeps the saved note', async () => {
    const { row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Judul', 'Isi', ['Agent']));
    deleteFailure = { status: 500, body: { error: 'D1 tidak tersedia' } };

    const result = await importAgentInbox(keys, row);

    expect(notesById.size).toBe(1);
    expect(inbox.has('agent-1')).toBe(true);
    expect(result.imported).toBe(0);
    expect(result.failed).toEqual([{ id: 'agent-1', stage: 'delete', reason: expect.stringContaining('D1 tidak tersedia') }]);
  });

  it('reports a corrupt item at stage unseal while the others import', async () => {
    const { dek, row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Satu', 'isi satu', ['A']), '2026-11-28T08:00:01.000Z');
    const valid = await put('agent-2', pubRaw, payload('Dua', 'isi dua', ['B']), '2026-11-28T08:00:02.000Z');
    await put('agent-3', pubRaw, payload('Tiga', 'isi tiga', ['C']), '2026-11-28T08:00:03.000Z');
    // Flip the last ciphertext character so AES-GCM authentication fails.
    const last = valid.envelope.length - 1;
    const corrupt = valid.envelope.slice(0, last) + (valid.envelope[last] === 'A' ? 'B' : 'A');
    expect(corrupt).not.toBe(valid.envelope);
    inbox.set('agent-2', { ...valid, envelope: corrupt });

    const result = await importAgentInbox(keys, row);

    expect(result.imported).toBe(2);
    expect(result.failed).toHaveLength(1);
    expect(result.failed[0]).toEqual(expect.objectContaining({ id: 'agent-2', stage: 'unseal' }));
    expect(result.failed[0].reason.length).toBeGreaterThan(0);
    const titles = await Promise.all(noteInserts().map((c) => decryptV3(String(c.body.data?.title), dek)));
    expect(titles).toEqual(['Satu', 'Tiga']);
    expect(inboxDeletes().map((c) => idFilter(c.body))).toEqual(['agent-1', 'agent-3']);
    expect([...inbox.keys()]).toEqual(['agent-2']);
  });

  it('reports a sealed item that is not a v1 note at stage payload and keeps it', async () => {
    const { row, pubRaw, keys } = await setup();
    await put('agent-9', pubRaw, '{"v":2,"title":"x"}');
    await put('agent-1', pubRaw, payload('Baik', 'isi', ['A']));

    const result = await importAgentInbox(keys, row);

    expect(result.imported).toBe(1);
    expect(result.failed).toEqual([expect.objectContaining({ id: 'agent-9', stage: 'payload' })]);
    expect([...inbox.keys()]).toEqual(['agent-9']);
  });

  it('unseals with the key derived from the private key, not the stored public-key column', async () => {
    const { dek, row, pubRaw, keys } = await setup();
    await put('agent-1', pubRaw, payload('Benar', 'isi', ['A']));
    const other = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
    const swapped = b64u(new Uint8Array(await crypto.subtle.exportKey('raw', other.publicKey)));
    expect(swapped).not.toBe(row.inbox_public_key);

    const result = await importAgentInbox(keys, { ...row, inbox_public_key: swapped });

    expect(result).toEqual({ imported: 1, failed: [] });
    expect(await decryptV3(String(noteInserts()[0].body.data?.title), dek)).toBe('Benar');
  });
});
