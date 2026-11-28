import { describe, it, expect, beforeEach, beforeAll, afterEach, vi } from 'vitest';
import { saveDraft, loadDraft, clearDraft, clearAllDrafts, encryptPlainDrafts } from '../noteDraftStorage';
import { generateDek, encryptV3, isV3 } from '../e2ee/keys';

describe('noteDraftStorage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('should save and load a draft', () => {
    saveDraft('note-1', 'My Title', 'My Content');
    const draft = loadDraft('note-1');
    expect(draft).not.toBeNull();
    expect(draft!.title).toBe('My Title');
    expect(draft!.content).toBe('My Content');
    expect(draft!.savedAt).toBeGreaterThan(0);
  });

  it('should return null for a non-existent draft', () => {
    expect(loadDraft('missing')).toBeNull();
  });

  it('should clear a specific draft', () => {
    saveDraft('note-1', 'Title', 'Content');
    saveDraft('note-2', 'Title 2', 'Content 2');

    clearDraft('note-1');

    expect(loadDraft('note-1')).toBeNull();
    expect(loadDraft('note-2')).not.toBeNull();
  });

  it('should clear all drafts', () => {
    saveDraft('note-1', 'T1', 'C1');
    saveDraft('note-2', 'T2', 'C2');
    // Non-draft key should survive
    localStorage.setItem('other-key', 'keep');

    clearAllDrafts();

    expect(loadDraft('note-1')).toBeNull();
    expect(loadDraft('note-2')).toBeNull();
    expect(localStorage.getItem('other-key')).toBe('keep');
  });

  it('should overwrite an existing draft', () => {
    saveDraft('note-1', 'Old Title', 'Old Content');
    saveDraft('note-1', 'New Title', 'New Content');

    const draft = loadDraft('note-1');
    expect(draft!.title).toBe('New Title');
    expect(draft!.content).toBe('New Content');
  });

  it('should handle empty content gracefully', () => {
    saveDraft('note-1', '', '');
    const draft = loadDraft('note-1');
    expect(draft!.title).toBe('');
    expect(draft!.content).toBe('');
  });
});

describe('noteDraftStorage with a DEK', () => {
  const TITLE = 'Draf surat lamaran';
  const CONTENT = 'Paragraf pembuka yang belum selesai';
  let key: { dek: CryptoKey; keyId: string };

  beforeAll(async () => {
    key = { dek: await generateDek(), keyId: 'k1' };
  });

  beforeEach(() => {
    localStorage.clear();
  });

  const rawDraft = (noteId: string) => localStorage.getItem(`note-draft-${noteId}`) ?? '';

  it('stores a keyed draft as v3 at rest and reads it back with the key', async () => {
    await saveDraft('note-1', TITLE, CONTENT, key);

    const raw = rawDraft('note-1');
    expect(raw).not.toContain(TITLE);
    expect(raw).not.toContain(CONTENT);
    const stored = JSON.parse(raw) as { title: string; content: string };
    expect(isV3(stored.title)).toBe(true);
    expect(isV3(stored.content)).toBe(true);

    const draft = await loadDraft('note-1', key);
    expect(draft!.title).toBe(TITLE);
    expect(draft!.content).toBe(CONTENT);
  });

  it('re-encrypts a plaintext legacy draft the first time it is read with the key', async () => {
    saveDraft('note-1', TITLE, CONTENT);
    const savedAt = loadDraft('note-1')!.savedAt;

    const draft = await loadDraft('note-1', key);

    expect(draft!.title).toBe(TITLE);
    expect(draft!.content).toBe(CONTENT);
    expect(draft!.savedAt).toBe(savedAt);
    const raw = rawDraft('note-1');
    expect(raw).not.toContain(TITLE);
    const stored = JSON.parse(raw) as { title: string; content: string; savedAt: number };
    expect(isV3(stored.title)).toBe(true);
    expect(isV3(stored.content)).toBe(true);
    expect(stored.savedAt).toBe(savedAt);
  });

  it('never hands a v3 draft to a reader without the key', async () => {
    localStorage.setItem(
      'note-draft-note-1',
      JSON.stringify({
        title: await encryptV3(TITLE, key.dek, key.keyId),
        content: await encryptV3(CONTENT, key.dek, key.keyId),
        savedAt: Date.now(),
      }),
    );

    expect(loadDraft('note-1')).toBeNull();
  });
});

describe('encryptPlainDrafts', () => {
  const TITLE = 'Draf surat lamaran';
  const CONTENT = 'Paragraf pembuka yang belum selesai';
  let key: { dek: CryptoKey; keyId: string };

  beforeAll(async () => {
    key = { dek: await generateDek(), keyId: 'k1' };
  });

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const ownsAll = async () => true;
  const rawDraft = (noteId: string) => localStorage.getItem(`note-draft-${noteId}`) ?? '';
  const storedDraft = (noteId: string) =>
    JSON.parse(rawDraft(noteId)) as { title: string; content: string; savedAt: number };

  it('rewrites every plaintext draft on the device to v3 and keeps savedAt', async () => {
    saveDraft('note-1', TITLE, CONTENT);
    saveDraft('note-2', 'Judul kedua', 'Isi kedua');
    const savedAt = storedDraft('note-1').savedAt;

    const result = await encryptPlainDrafts(key, ownsAll);

    expect(result.encrypted.sort()).toEqual(['note-1', 'note-2']);
    expect(result.failed).toEqual([]);
    for (const id of ['note-1', 'note-2']) {
      const stored = storedDraft(id);
      expect(isV3(stored.title)).toBe(true);
      expect(isV3(stored.content)).toBe(true);
    }
    expect(rawDraft('note-1')).not.toContain(TITLE);
    expect(rawDraft('note-1')).not.toContain(CONTENT);
    expect(storedDraft('note-1').savedAt).toBe(savedAt);
    const draft = await loadDraft('note-1', key);
    expect(draft!.title).toBe(TITLE);
    expect(draft!.content).toBe(CONTENT);
  });

  it('leaves a draft that is already v3 byte for byte unchanged', async () => {
    await saveDraft('note-1', TITLE, CONTENT, key);
    const before = rawDraft('note-1');

    const result = await encryptPlainDrafts(key, ownsAll);

    expect(rawDraft('note-1')).toBe(before);
    expect(result.encrypted).toEqual([]);
    expect(result.failed).toEqual([]);
  });

  it('encrypts only the plaintext field of a half-v3 draft', async () => {
    const v3Title = await encryptV3(TITLE, key.dek, key.keyId);
    localStorage.setItem('note-draft-note-1', JSON.stringify({ title: v3Title, content: CONTENT, savedAt: 5 }));

    await encryptPlainDrafts(key, ownsAll);

    const stored = storedDraft('note-1');
    expect(stored.title).toBe(v3Title);
    expect(isV3(stored.content)).toBe(true);
    expect(rawDraft('note-1')).not.toContain(CONTENT);
    expect(stored.savedAt).toBe(5);
  });

  it('leaves the draft of a note this user does not own unchanged', async () => {
    saveDraft('own-note', TITLE, CONTENT);
    saveDraft('other-user-note', 'Draf orang lain', 'Isi orang lain');
    const before = rawDraft('other-user-note');

    const result = await encryptPlainDrafts(key, async (noteId) => noteId === 'own-note');

    expect(result.encrypted).toEqual(['own-note']);
    expect(rawDraft('other-user-note')).toBe(before);
    expect(isV3(storedDraft('own-note').content)).toBe(true);
  });

  it('leaves a draft it cannot encrypt as is and logs the failure without its text', async () => {
    saveDraft('note-1', TITLE, CONTENT);
    const before = rawDraft('note-1');
    const logs: unknown[][] = [];
    for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const) {
      vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
        logs.push(args);
      });
    }
    // A key without the encrypt usage makes WebCrypto refuse, like a broken or wrong DEK would.
    const decryptOnly = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt']);

    const result = await encryptPlainDrafts({ dek: decryptOnly, keyId: 'k1' }, ownsAll);

    expect(rawDraft('note-1')).toBe(before);
    expect(result.failed).toEqual(['note-1']);
    expect(result.encrypted).toEqual([]);
    expect(logs.length).toBeGreaterThan(0);
    const logged = logs.map((args) => args.map((a) => (a instanceof Error ? `${a.name} ${a.message}` : String(a))).join(' '));
    for (const line of logged) {
      expect(line).not.toContain(TITLE);
      expect(line).not.toContain(CONTENT);
    }
  });
});
