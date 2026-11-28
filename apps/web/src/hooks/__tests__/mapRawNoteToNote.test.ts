import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock Supabase client before importing modules that depend on it
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {},
}));

import {
  mapRawNoteToNote,
  mapRawNotes,
  getCachedDecryption,
  setCachedDecryption,
  removeCachedDecryption,
  UNREADABLE_MARKER,
  shouldRecoverLocal,
} from '../useNotesFetcher';
import { syncManager } from '@/lib/syncManager';
import type { LocalNote } from '@/lib/db';
import {
  deriveEncryptionKey,
  encryptText,
  generateSalt,
  saltToBase64,
  ENCRYPTION_VERSION_V1,
  ENCRYPTION_VERSION_V2,
  PBKDF2_ITERATIONS_V1,
  PBKDF2_ITERATIONS_V2,
} from '@/lib/encryption';

const TEST_PASSPHRASE = 'test-user-id:test@example.com';

async function createKeyring() {
  const salt = generateSalt();
  const keyV1 = await deriveEncryptionKey(TEST_PASSPHRASE, salt, PBKDF2_ITERATIONS_V1);
  const keyV2 = await deriveEncryptionKey(TEST_PASSPHRASE, salt, PBKDF2_ITERATIONS_V2);
  return {
    salt,
    keyV2,
    keyring: {
      [ENCRYPTION_VERSION_V1]: keyV1,
      [ENCRYPTION_VERSION_V2]: keyV2,
    },
  };
}

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'note-1',
    title: 'Test Title',
    content: 'Test Content',
    timestamp: Date.now(),
    pinned: false,
    labels: ['tag'],
    archived: false,
    encrypted: false,
    ...overrides,
  };
}

describe('mapRawNoteToNote', () => {
  beforeEach(() => {
    removeCachedDecryption('note-1');
  });

  it('should pass through non-encrypted notes as-is', async () => {
    const row = makeRow({ encrypted: false });
    const note = await mapRawNoteToNote(row, null, {});
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Test Title');
    expect(note!.content).toBe('Test Content');
  });

  it('should decrypt encrypted notes with correct keyring', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Encrypted Title', keyV2, salt);
    const encContent = await encryptText('Encrypted Content', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: encContent,
      encrypted: true,
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Encrypted Title');
    expect(note!.content).toBe('Encrypted Content');
  });

  it('should return null when encryption key is invalid', async () => {
    const row = makeRow({ encrypted: true, title: 'v2|a|b|c' });
    const note = await mapRawNoteToNote(row, null, {});
    expect(note).toBeNull();
  });

  it('should return note with [Unreadable] content when content decryption fails but title succeeds', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Good Title', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: 'v2|bad|data|here',  // invalid encrypted content
      encrypted: true,
    });

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const note = await mapRawNoteToNote(row, keyV2, keyring);
    consoleSpy.mockRestore();

    expect(note).not.toBeNull();
    expect(note!.title).toBe('Good Title');
    expect(note!.content).toBe(UNREADABLE_MARKER);
  });

  it('should return note with [Unreadable] title and content when both decryption fail', async () => {
    const { keyV2, keyring } = await createKeyring();

    const row = makeRow({
      title: 'v2|bad|title|data',
      content: 'v2|bad|data|here',
      encrypted: true,
    });

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const note = await mapRawNoteToNote(row, keyV2, keyring);
    consoleSpy.mockRestore();

    expect(note).not.toBeNull();
    expect(note!.title).toBe(UNREADABLE_MARKER);
    expect(note!.content).toBe(UNREADABLE_MARKER);
  });

  it('should handle empty content on encrypted notes (paginated fetch)', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Title Only', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: undefined,  // not selected in paginated query
      encrypted: true,
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Title Only');
    expect(note!.content).toBe('');
  });

  it('should use decryption cache when available', async () => {
    setCachedDecryption('note-1', 'Cached Title', 'Cached Content');

    const row = makeRow({ encrypted: true, title: 'encrypted-title' });
    const note = await mapRawNoteToNote(row, null, {});

    // Cache has non-empty content so it should be used (key validity not checked)
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Cached Title');
    expect(note!.content).toBe('Cached Content');
  });

  it('should use decryption cache even when cached content is empty', async () => {
    setCachedDecryption('note-1', 'Cached Title', '');

    const row = makeRow({ encrypted: true, title: 'encrypted-title' });
    const note = await mapRawNoteToNote(row, null, {});

    // Cache with empty content should still be used (legitimate empty note)
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Cached Title');
    expect(note!.content).toBe('');
  });

  it('should cache decrypted note even when content is empty', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Title Only', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: undefined, // no content
      encrypted: true,
    });

    // First call — should decrypt and cache
    const note1 = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note1).not.toBeNull();
    expect(note1!.title).toBe('Title Only');
    expect(note1!.content).toBe('');

    // Second call with null key — should use cache (not require key)
    const note2 = await mapRawNoteToNote(row, null, {});
    expect(note2).not.toBeNull();
    expect(note2!.title).toBe('Title Only');
    expect(note2!.content).toBe('');
  });

  it('should handle plaintext content on encrypted flag (no pipe chars)', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Enc Title', keyV2, salt);

    // Content is plaintext but encrypted flag is true
    const row = makeRow({
      title: encTitle,
      content: 'This is plaintext content with no pipe chars',
      encrypted: true,
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Enc Title');
    // decryptText returns non-encrypted text as-is
    expect(note!.content).toBe('This is plaintext content with no pipe chars');
  });

  it('should decrypt v1 format notes using the keyring', async () => {
    const { salt, keyring } = await createKeyring();
    const keyV1 = keyring[ENCRYPTION_VERSION_V1];
    const keyV2 = keyring[ENCRYPTION_VERSION_V2];

    // Manually construct v1 encrypted title and content (same as encryption.test.ts pattern)
    const encoder = new TextEncoder();

    const titleData = encoder.encode('Legacy V1 Title');
    const titleIv = crypto.getRandomValues(new Uint8Array(12));
    const titleCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: titleIv }, keyV1, titleData);
    const v1Title = ['v1', saltToBase64(salt), saltToBase64(titleIv), saltToBase64(new Uint8Array(titleCipher))].join('|');

    const contentData = encoder.encode('Legacy V1 Content');
    const contentIv = crypto.getRandomValues(new Uint8Array(12));
    const contentCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: contentIv }, keyV1, contentData);
    const v1Content = ['v1', saltToBase64(salt), saltToBase64(contentIv), saltToBase64(new Uint8Array(contentCipher))].join('|');

    const row = makeRow({
      title: v1Title,
      content: v1Content,
      encrypted: true,
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Legacy V1 Title');
    expect(note!.content).toBe('Legacy V1 Content');
  });
  it('should decrypt content when encrypted=false but title has v2| prefix (flag mismatch)', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Mismatch Title', keyV2, salt);
    const encContent = await encryptText('Mismatch Content', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: encContent,
      encrypted: false,  // Flag says plaintext but content is actually encrypted
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Mismatch Title');
    expect(note!.content).toBe('Mismatch Content');
  });

  it('should decrypt content when encrypted=false but title has v1| prefix (flag mismatch)', async () => {
    const { salt, keyring } = await createKeyring();
    const keyV1 = keyring[ENCRYPTION_VERSION_V1];
    const keyV2 = keyring[ENCRYPTION_VERSION_V2];

    const encoder = new TextEncoder();
    const titleData = encoder.encode('V1 Mismatch Title');
    const titleIv = crypto.getRandomValues(new Uint8Array(12));
    const titleCipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: titleIv }, keyV1, titleData);
    const v1Title = ['v1', saltToBase64(salt), saltToBase64(titleIv), saltToBase64(new Uint8Array(titleCipher))].join('|');

    const row = makeRow({
      title: v1Title,
      content: 'Plain content',
      encrypted: false,  // Flag says plaintext but title is actually v1 encrypted
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('V1 Mismatch Title');
    expect(note!.content).toBe('Plain content');  // Content is actually plaintext
  });

  it('should return plaintext as-is when encrypted=false and no encryption prefix', async () => {
    const { keyV2, keyring } = await createKeyring();

    const row = makeRow({
      title: 'Plain Title with | pipe',
      content: 'Plain Content',
      encrypted: false,
    });

    const note = await mapRawNoteToNote(row, keyV2, keyring);
    expect(note).not.toBeNull();
    expect(note!.title).toBe('Plain Title with | pipe');
    expect(note!.content).toBe('Plain Content');
  });

  it('should skip mismatch decryption when no encryption key available', async () => {
    const { salt, keyV2 } = await createKeyring();
    const encTitle = await encryptText('Enc Title', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: 'Some content',
      encrypted: false,  // Flag says plaintext but title is encrypted
    });

    // No valid encryption key — should return raw content without attempting decryption
    const note = await mapRawNoteToNote(row, null, {});
    expect(note).not.toBeNull();
    expect(note!.title).toBe(encTitle);  // Raw encrypted string since no key
  });

  it('should handle plaintext content on encrypted flag with pipe chars', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Good Title', keyV2, salt);

    // Content is plaintext WITH pipe chars but encrypted flag is true
    const row = makeRow({
      title: encTitle,
      content: 'option A | option B | option C',
      encrypted: true,
    });

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const note = await mapRawNoteToNote(row, keyV2, keyring);
    consoleSpy.mockRestore();

    expect(note).not.toBeNull();
    expect(note!.title).toBe('Good Title');
    // decryptText now returns plaintext with pipes as-is (not [Unreadable])
    expect(note!.content).toBe('option A | option B | option C');
  });

  it('should NOT cache [Unreadable] content so decryption can be retried', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Retryable Title', keyV2, salt);

    const row = makeRow({
      title: encTitle,
      content: 'v2|bad|data|here',  // will fail decryption
      encrypted: true,
    });

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const note = await mapRawNoteToNote(row, keyV2, keyring);
    consoleSpy.mockRestore();

    expect(note).not.toBeNull();
    expect(note!.content).toBe(UNREADABLE_MARKER);

    // The note should NOT be cached — so a future retry can re-attempt decryption
    expect(getCachedDecryption('note-1')).toBeNull();
  });
});

describe('mapRawNotes', () => {
  it('should map multiple notes including unreadable ones', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Good Note', keyV2, salt);
    const encContent = await encryptText('Good Content', keyV2, salt);

    const rows = [
      makeRow({ id: 'good', title: encTitle, content: encContent, encrypted: true }),
      makeRow({ id: 'bad', title: 'v2|bad|title|data', content: 'v2|bad|data|here', encrypted: true }),
      makeRow({ id: 'plain', title: 'Plain', content: 'Plain Content', encrypted: false }),
    ];

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const notes = await mapRawNotes('user-1', rows, keyV2, keyring);
    consoleSpy.mockRestore();

    // All three notes should be present (bad note shows as [Unreadable])
    expect(notes.length).toBe(3);
    expect(notes.find(n => n.id === 'good')?.content).toBe('Good Content');
    expect(notes.find(n => n.id === 'bad')?.title).toBe(UNREADABLE_MARKER);
    expect(notes.find(n => n.id === 'bad')?.content).toBe(UNREADABLE_MARKER);
    expect(notes.find(n => n.id === 'plain')?.content).toBe('Plain Content');
  });

  it('should keep notes where title decrypts but content fails as [Unreadable]', async () => {
    const { salt, keyV2, keyring } = await createKeyring();
    const encTitle = await encryptText('Partial Note', keyV2, salt);

    const rows = [
      makeRow({ id: 'partial', title: encTitle, content: 'v2|bad|data|here', encrypted: true }),
    ];

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const notes = await mapRawNotes('user-1', rows, keyV2, keyring);
    consoleSpy.mockRestore();

    expect(notes.length).toBe(1);
    expect(notes[0].title).toBe('Partial Note');
    expect(notes[0].content).toBe(UNREADABLE_MARKER);
  });

  describe('enrich from the local copy', () => {
    const localCopy = (id: string, overrides: Record<string, unknown>) =>
      ({ ...makeRow({ id, timestamp: 1000 }), user_id: 'user-1', ...overrides }) as LocalNote;
    // A list row: the paginated query does not select content.
    const listRow = (id: string) => ({
      id,
      title: 'Test Title',
      timestamp: 1000,
      pinned: false,
      labels: [],
      archived: false,
      encrypted: false,
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('does not treat a seeded placeholder as loaded content', async () => {
      vi.spyOn(syncManager, 'getLocalNotes').mockResolvedValue([
        localCopy('seeded', { content: '', contentLoaded: false }),
      ]);

      const notes = await mapRawNotes('user-1', [listRow('seeded')], null, {});

      expect(notes).toHaveLength(1);
      expect(notes[0].contentLoaded).toBe(false);
    });

    it('uses a local copy that has no contentLoaded flag', async () => {
      vi.spyOn(syncManager, 'getLocalNotes').mockResolvedValue([
        localCopy('legacy', { content: 'Local body' }),
      ]);

      const notes = await mapRawNotes('user-1', [listRow('legacy')], null, {});

      expect(notes[0].content).toBe('Local body');
      expect(notes[0].contentLoaded).toBe(true);
    });
  });
});

describe('shouldRecoverLocal', () => {
  const server = { content: '', timestamp: 2000 };

  it('recovers when the local copy has content and is newer than the empty server note', () => {
    expect(shouldRecoverLocal({ content: 'body', timestamp: 2001 }, server)).toBe(true);
  });

  it('does not recover when the server note is newer', () => {
    expect(shouldRecoverLocal({ content: 'body', timestamp: 1999 }, server)).toBe(false);
  });

  it('does not recover when both have the same timestamp', () => {
    expect(shouldRecoverLocal({ content: 'body', timestamp: 2000 }, server)).toBe(false);
  });

  it('does not recover when the server note has content', () => {
    expect(
      shouldRecoverLocal({ content: 'body', timestamp: 2001 }, { content: 'kept', timestamp: 2000 })
    ).toBe(false);
  });

  it('does not recover from an empty or missing local copy', () => {
    expect(shouldRecoverLocal({ content: '', timestamp: 2001 }, server)).toBe(false);
    expect(shouldRecoverLocal(undefined, server)).toBe(false);
  });
});
