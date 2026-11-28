import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join, resolve } from 'path';
import { generateDek, encryptV3 } from '../keys';
import { mapRawNoteToNote, removeCachedDecryption } from '@/hooks/useNotesFetcher';
import { notesSearchCache } from '@/lib/searchCache';
import { notesApi } from '@/api/notesApi';
import type { Note } from '@/hooks/useNotes';

const KEY_ID = 'k1';
const TIMESTAMP = 1_700_000_000_000;
const SRC = resolve(__dirname, '../../..');

let dek: CryptoKey;

beforeAll(async () => {
  dek = await generateDek();
});

beforeEach(() => {
  notesSearchCache.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
});

// The id is kept so a test can map the same note twice; the decryption cache is
// cleared each time so every call really decrypts the v3 row.
const decryptV3Note = async (
  id: string,
  fields: { title: string; content?: string; labels?: string[] }
): Promise<Note> => {
  const row = {
    id,
    title: await encryptV3(fields.title, dek, KEY_ID),
    ...(fields.content === undefined ? {} : { content: await encryptV3(fields.content, dek, KEY_ID) }),
    timestamp: TIMESTAMP,
    pinned: false,
    labels: fields.labels ?? [],
    archived: false,
    encrypted: true,
  };
  removeCachedDecryption(id);
  const note = await mapRawNoteToNote(row, null, {}, dek);
  removeCachedDecryption(id);
  if (!note) throw new Error('v3 row did not decrypt');
  return note;
};

const search = (notes: Note[], query: string): Note[] => {
  notesSearchCache.updateIndex(notes);
  return notesSearchCache.filterNotes(notes, query, null);
};

describe('searching notes on the client', () => {
  it('finds a v3 note by a word in its decrypted content without any request', async () => {
    const coffee = await decryptV3Note(crypto.randomUUID(), {
      title: 'Belanja mingguan',
      content: 'Beli Kopi susu dan roti',
    });
    const other = await decryptV3Note(crypto.randomUUID(), {
      title: 'Rapat tim',
      content: 'Bahas jadwal rilis',
    });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('[]'));

    const results = search([coffee, other], 'kopi');

    expect(results.map((n) => n.id)).toEqual([coffee.id]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('finds a v3 note by its label', async () => {
    const labelled = await decryptV3Note(crypto.randomUUID(), {
      title: 'Daftar pagi',
      content: 'Siapkan gelas',
      labels: ['Kopi'],
    });
    const other = await decryptV3Note(crypto.randomUUID(), {
      title: 'Rapat tim',
      content: 'Bahas jadwal rilis',
      labels: ['kerja'],
    });

    const results = search([labelled, other], 'kopi');

    expect(results.map((n) => n.id)).toEqual([labelled.id]);
  });

  it('finds a note whose content was decrypted after the first search, with the same timestamp', async () => {
    const id = crypto.randomUUID();
    // A paginated row carries no content until the note is opened.
    const listed = await decryptV3Note(id, { title: 'Belanja mingguan' });
    expect(search([listed], 'kopi')).toEqual([]);

    const opened = await decryptV3Note(id, { title: 'Belanja mingguan', content: 'Beli kopi susu' });
    expect(opened.timestamp).toBe(listed.timestamp);

    expect(search([opened], 'kopi').map((n) => n.id)).toEqual([id]);
  });

  it('never calls the search_notes RPC from the client', () => {
    expect(notesApi).not.toHaveProperty('searchNotes');

    const callers = (readdirSync(SRC, { recursive: true }) as string[])
      .filter((file) => /\.(ts|tsx)$/.test(file) && !/(__tests__|\.test\.)/.test(file))
      .filter((file) => /['"`]search_notes['"`]/.test(readFileSync(join(SRC, file), 'utf8')));

    expect(callers).toEqual([]);
  });
});
