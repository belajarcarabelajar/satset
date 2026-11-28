import { describe, it, expect, beforeAll } from 'vitest';
import { encryptText } from '../../encryption';
import { generateDek, encryptV3, isV3 } from '../keys';
import { mapRawNoteToNote, UNREADABLE_MARKER } from '@/hooks/useNotesFetcher';

const KEY_ID = 'k1';
const TITLE = 'Rencana liburan keluarga';
const CONTENT = 'Berangkat Jumat pagi, tiket sudah dibayar';
const SALT = Uint8Array.from({ length: 16 }, (_, i) => i + 1);

let dek: CryptoKey;
let legacyKey: CryptoKey;
let keyring: Record<string, CryptoKey>;

beforeAll(async () => {
  dek = await generateDek();
  legacyKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  keyring = { v2: legacyKey };
});

// Each test gets its own id so the in-memory decryption cache cannot answer for it.
const v3Row = async (encrypted = true) => ({
  id: crypto.randomUUID(),
  title: await encryptV3(TITLE, dek, KEY_ID),
  content: await encryptV3(CONTENT, dek, KEY_ID),
  timestamp: 1_700_000_000_000,
  pinned: false,
  labels: [],
  archived: false,
  encrypted,
});

describe('reading v3 notes', () => {
  it('shows a v3 row decrypted with the DEK', async () => {
    const note = await mapRawNoteToNote(await v3Row(), legacyKey, keyring, dek);

    expect(note).not.toBeNull();
    expect(note!.title).toBe(TITLE);
    expect(note!.content).toBe(CONTENT);
  });

  it('shows a v3 row when only the DEK is available', async () => {
    const note = await mapRawNoteToNote(await v3Row(), null, {}, dek);

    expect(note).not.toBeNull();
    expect(note!.title).toBe(TITLE);
    expect(note!.content).toBe(CONTENT);
  });

  it('decrypts a v3 row whose encrypted flag is false', async () => {
    const note = await mapRawNoteToNote(await v3Row(false), legacyKey, keyring, dek);

    expect(note).not.toBeNull();
    expect(note!.title).toBe(TITLE);
    expect(note!.content).toBe(CONTENT);
  });

  it('shows the unreadable marker, never the raw blob, for a v3 row without a DEK', async () => {
    const row = await v3Row();
    const note = await mapRawNoteToNote(row, legacyKey, keyring, null);

    expect(note).not.toBeNull();
    expect(isV3(note!.title)).toBe(false);
    expect(isV3(note!.content)).toBe(false);
    expect(note!.title).toBe(UNREADABLE_MARKER);
    expect(note!.content).toBe(UNREADABLE_MARKER);
  });

  // Guard for the legacy path: passes on the base code by design.
  it('still reads a legacy v2 row through the keyring when a DEK is set', async () => {
    const row = {
      id: crypto.randomUUID(),
      title: await encryptText(TITLE, legacyKey, SALT),
      content: await encryptText(CONTENT, legacyKey, SALT),
      timestamp: 1_700_000_000_000,
      pinned: false,
      labels: [],
      archived: false,
      encrypted: true,
    };
    const note = await mapRawNoteToNote(row, legacyKey, keyring, dek);

    expect(note!.title).toBe(TITLE);
    expect(note!.content).toBe(CONTENT);
  });
});
