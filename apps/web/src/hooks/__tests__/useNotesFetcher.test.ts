import { useState } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import type { User } from '@supabase/supabase-js';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {},
}));

import { useNotesFetcher } from '../useNotesFetcher';
import type { Note } from '@/hooks/useNotes';
import type { EncryptionConfig } from '@/types/encryption';
import type { LocalNote } from '@/lib/db';
import { notesApi } from '@/api/notesApi';
import { syncManager } from '@/lib/syncManager';

const USER_ID = 'user-1';
// Props must keep their identity across renders, or the main fetch effect runs again.
const user = { id: USER_ID } as User;
let encryption: EncryptionConfig;

interface ServerRow {
  id: string;
  title: string;
  content?: string;
  timestamp: number;
  pinned: boolean;
  labels: string[];
  archived: boolean;
  encrypted: boolean;
}

function listRow(id: string, overrides: Partial<ServerRow> = {}): ServerRow {
  return {
    id,
    title: `Note ${id}`,
    timestamp: 1000,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    ...overrides,
  };
}

function localRow(id: string, overrides: Partial<LocalNote> = {}): LocalNote {
  return {
    ...listRow(id),
    user_id: USER_ID,
    content: '',
    ...overrides,
  } as LocalNote;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function useHarness(initialActiveNoteId: string | null) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [totalNotesCount, setTotalNotesCount] = useState(0);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(initialActiveNoteId);
  const fetcher = useNotesFetcher({
    user,
    notes,
    setNotes,
    encryption,
    setTotalNotesCount,
    activeNoteId,
    setActiveNoteId,
    totalNotesCount,
  });
  return { notes, setNotes, fetcher };
}

function mockList(rows: ServerRow[], count: number) {
  vi.spyOn(notesApi, 'getNotesCount').mockResolvedValue({ count, error: null } as never);
  return vi
    .spyOn(notesApi, 'getNotesPaginated')
    .mockResolvedValue({ data: rows, error: null } as never);
}

describe('useNotesFetcher', () => {
  beforeAll(async () => {
    const encryptionKey = await crypto.subtle.generateKey(
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
    encryption = { isKeyReady: true, encryptionKey, encryptionSalt: null, keyring: {} };
  });

  beforeEach(() => {
    vi.spyOn(syncManager, 'getLocalNotes').mockResolvedValue([]);
    vi.spyOn(syncManager, 'getLocalNote').mockResolvedValue(undefined);
    vi.spyOn(syncManager, 'seedLocalNotes').mockResolvedValue(undefined);
    vi.spyOn(notesApi, 'updateNote').mockResolvedValue({ data: null, error: null } as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('refreshNotes', () => {
    it('lets loadMoreNotes call the API again after the first page of a refresh failed', async () => {
      const rows = Array.from({ length: 20 }, (_, i) => listRow(`n${i}`, { content: 'body' }));
      const getNotesPaginated = mockList(rows, 40);

      const { result } = renderHook(() => useHarness(null));
      await waitFor(() => expect(result.current.notes).toHaveLength(20));
      await waitFor(() => expect(result.current.fetcher.loading).toBe(false));

      getNotesPaginated.mockResolvedValueOnce({ data: null, error: { message: 'boom' } } as never);
      act(() => {
        result.current.fetcher.refreshNotes();
      });
      await waitFor(() => expect(getNotesPaginated).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(result.current.fetcher.loading).toBe(false));

      getNotesPaginated.mockClear();
      await act(async () => {
        await result.current.fetcher.loadMoreNotes();
      });

      expect(getNotesPaginated).toHaveBeenCalledWith(USER_ID, 0, 20);
    });
  });

  describe('lazy content load', () => {
    it('loads the server content into a note nobody edited meanwhile', async () => {
      mockList([listRow('a')], 1);
      vi.spyOn(notesApi, 'getNoteById').mockResolvedValue({
        data: listRow('a', { content: 'server content' }),
        error: null,
      } as never);

      const { result } = renderHook(() => useHarness('a'));

      await waitFor(() => expect(result.current.notes[0]?.contentLoaded).toBe(true));
      expect(result.current.notes[0].content).toBe('server content');
    });

    it('keeps a content edit made on the active note while its content request was pending', async () => {
      mockList([listRow('a')], 1);
      const pending = deferred<unknown>();
      const getNoteById = vi.spyOn(notesApi, 'getNoteById').mockReturnValue(pending.promise as never);

      const { result } = renderHook(() => useHarness('a'));
      await waitFor(() => expect(getNoteById).toHaveBeenCalledWith('a', USER_ID));

      // Same shape useNotesMutator.updateNote writes: the fields plus a new timestamp.
      act(() => {
        result.current.setNotes((prev) =>
          prev.map((n) => (n.id === 'a' ? { ...n, content: 'local edit', timestamp: 5000 } : n))
        );
      });
      await act(async () => {
        pending.resolve({ data: listRow('a', { content: 'server content' }), error: null });
      });

      await waitFor(() => expect(result.current.notes[0].contentLoaded).toBe(true));
      expect(result.current.notes[0].content).toBe('local edit');
      expect(result.current.notes[0].timestamp).toBe(5000);
    });

    it('keeps a title edit made on a background note and still loads its content', async () => {
      mockList([listRow('a')], 1);
      const pending = deferred<unknown>();
      const getNoteById = vi.spyOn(notesApi, 'getNoteById').mockReturnValue(pending.promise as never);

      const { result } = renderHook(() => useHarness(null));
      await waitFor(() => expect(getNoteById).toHaveBeenCalledWith('a', USER_ID));

      act(() => {
        result.current.setNotes((prev) =>
          prev.map((n) => (n.id === 'a' ? { ...n, title: 'Renamed', timestamp: 5000 } : n))
        );
      });
      await act(async () => {
        pending.resolve({ data: listRow('a', { content: 'server content' }), error: null });
      });

      await waitFor(() => expect(result.current.notes[0].contentLoaded).toBe(true));
      expect(result.current.notes[0].title).toBe('Renamed');
      expect(result.current.notes[0].content).toBe('server content');
    });
  });

  describe('recovery of empty server content', () => {
    it('leaves a deliberately emptied server note alone when the local copy is older', async () => {
      mockList([listRow('a', { timestamp: 2000 })], 1);
      vi.spyOn(notesApi, 'getNoteById').mockResolvedValue({
        data: listRow('a', { content: '', timestamp: 2000 }),
        error: null,
      } as never);
      vi.mocked(syncManager.getLocalNote).mockResolvedValue(
        localRow('a', { content: 'old local', timestamp: 1000 })
      );

      const { result } = renderHook(() => useHarness('a'));

      await waitFor(() => expect(result.current.notes[0]?.contentLoaded).toBe(true));
      expect(result.current.notes[0].content).toBe('');
      expect(notesApi.updateNote).not.toHaveBeenCalled();
    });

    it('pushes the local copy back when it is newer than the empty server note', async () => {
      mockList([listRow('a', { timestamp: 2000 })], 1);
      vi.spyOn(notesApi, 'getNoteById').mockResolvedValue({
        data: listRow('a', { content: '', timestamp: 2000 }),
        error: null,
      } as never);
      vi.mocked(syncManager.getLocalNote).mockResolvedValue(
        localRow('a', { content: 'newer local', timestamp: 3000 })
      );

      const { result } = renderHook(() => useHarness('a'));

      await waitFor(() => expect(result.current.notes[0]?.content).toBe('newer local'));
      expect(notesApi.updateNote).toHaveBeenCalledWith('a', USER_ID, { content: 'newer local' });
    });
  });
});
