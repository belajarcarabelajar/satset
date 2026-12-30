/**
 * Progress for `characters_count` weekly challenges, counted on the client from decrypted
 * note text. The server only holds ciphertext, so its length says nothing about what the
 * user wrote.
 *
 * Each load runs one content-free probe (`id, updated_at`) over the challenge window and
 * downloads content only for notes whose count is not yet known for that `updated_at`:
 * from the in-memory decryption cache of the notes list first, from the server otherwise.
 * Counts live in memory only, so a hard browser reload starts cold.
 */
import { api } from '@/api/client';
import {
  getCachedDecryption,
  mapRawNoteToNote,
  removeCachedDecryption,
  UNREADABLE_MARKER,
} from '@/hooks/useNotesFetcher';
import { isEncrypted } from '@/lib/encryption';
import { isV3 } from '@/lib/e2ee/keys';

// The gateway clamps a page to 500 rows (server/policy/sql.ts).
const PROBE_PAGE = 500;
// D1 binds at most 100 parameters per query; the gateway adds user scope and LIMIT to the ids.
const CONTENT_BATCH = 50;

interface CountEntry {
  updatedAt: string;
  chars: number;
}

// Keyed by note id; an entry is valid only while its updated_at matches the probe.
const countsByNote = new Map<string, CountEntry>();

export const resetChallengeCharactersMemo = (): void => {
  countsByNote.clear();
};

/** Characters of the note text without HTML tags; unreadable or still encrypted text counts as 0. */
const countPlainCharacters = (content: string | null | undefined): number => {
  if (!content || content === UNREADABLE_MARKER || isV3(content) || isEncrypted(content)) return 0;
  let chars = content.length;
  let open = content.indexOf('<');
  while (open !== -1) {
    const close = content.indexOf('>', open);
    if (close === -1) break; // An unclosed '<' is text.
    chars -= close - open + 1;
    open = content.indexOf('<', close + 1);
  }
  return chars;
};

interface ProbeRow {
  id: string;
  updated_at: string | null;
}

interface ContentRow {
  id: string;
  title: string;
  content: string | null;
  encrypted: boolean | null;
}

export async function fetchCharactersProgress(params: {
  userId: string;
  startIso: string;
  endIso: string;
  dek: CryptoKey;
}): Promise<number> {
  const { userId, startIso, endIso, dek } = params;

  const probe: ProbeRow[] = [];
  for (let offset = 0; ; offset += PROBE_PAGE) {
    const { data, error } = await api
      .from('notes')
      .select('id, updated_at')
      .eq('user_id', userId)
      .gte('created_at', startIso)
      .lte('created_at', endIso)
      // Offset paging needs a column that never changes between pages.
      .order('id', { ascending: true })
      .range(offset, offset + PROBE_PAGE - 1);
    if (error || !data) return 0;
    probe.push(...(data as ProbeRow[]));
    if (data.length < PROBE_PAGE) break;
  }

  let total = 0;
  const missing: ProbeRow[] = [];
  for (const row of probe) {
    const updatedAt = row.updated_at ?? '';
    const known = countsByNote.get(row.id);
    if (known && known.updatedAt === updatedAt) {
      total += known.chars;
      continue;
    }
    // Not stored in countsByNote: this cache has no version to check against the probe.
    const cached = getCachedDecryption(row.id);
    if (cached && cached.content !== '') {
      total += countPlainCharacters(cached.content);
      continue;
    }
    // The lazy notes list caches '' for a row whose content it never loaded; drop it so
    // mapRawNoteToNote decrypts the downloaded content instead of returning that ''.
    if (cached) removeCachedDecryption(row.id);
    missing.push(row);
  }

  if (missing.length === 0) return total;

  const updatedAtById = new Map(missing.map((row) => [row.id, row.updated_at ?? '']));
  const rows: ContentRow[] = [];
  for (let i = 0; i < missing.length; i += CONTENT_BATCH) {
    const ids = missing.slice(i, i + CONTENT_BATCH).map((row) => row.id);
    const { data, error: contentError } = await api
      .from('notes')
      .select('id, title, content, encrypted')
      .eq('user_id', userId)
      .in('id', ids);
    if (contentError || !data) return total;
    rows.push(...(data as ContentRow[]));
  }

  for (const row of rows) {
    // The real title goes in too: mapRawNoteToNote fills the notes list decryption cache.
    const note = await mapRawNoteToNote(
      {
        id: row.id,
        title: row.title,
        content: row.content,
        encrypted: !!row.encrypted,
        timestamp: 0,
        pinned: false,
        labels: [],
        archived: false,
      },
      null,
      {},
      dek,
    );
    const chars = countPlainCharacters(note?.content);
    // A failed decryption is retried on the next load, when the key may open it.
    if (note && note.content !== UNREADABLE_MARKER) {
      countsByNote.set(row.id, { updatedAt: updatedAtById.get(row.id) ?? '', chars });
    }
    total += chars;
  }
  return total;
}
