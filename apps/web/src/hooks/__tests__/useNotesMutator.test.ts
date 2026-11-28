import { useState } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { User } from '@supabase/supabase-js';

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {},
}));

import { useNotesMutator } from '../useNotesMutator';
import type { Note } from '@/hooks/useNotes';
import type { EncryptionConfig } from '@/types/encryption';
import { notesApi } from '@/api/notesApi';
import { syncManager } from '@/lib/syncManager';
import { NoteService, NoteLimitError } from '@/services/NoteService';
import { toast } from 'sonner';

const USER_ID = 'user-1';
const user = { id: USER_ID } as User;
const NO_ENCRYPTION: EncryptionConfig = {
  isKeyReady: false,
  encryptionKey: null,
  encryptionSalt: null,
  keyring: {},
};

function note(overrides: Partial<Note> = {}): Note {
  return {
    id: 'n1',
    title: 'Original title',
    content: 'Original content',
    contentLoaded: true,
    timestamp: 1000,
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function useHarness(initialNotes: Note[], encryption: EncryptionConfig) {
  const [notes, setNotes] = useState<Note[]>(initialNotes);
  const [totalNotesCount, setTotalNotesCount] = useState(initialNotes.length);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const mutator = useNotesMutator({
    user,
    setNotes,
    currentTier: 'free',
    totalNotesCount,
    setTotalNotesCount,
    encryption,
    markJustDeleted: () => {},
    activeNoteId,
    setActiveNoteId,
  });
  return { notes, setNotes, mutator, totalNotesCount, activeNoteId };
}

describe('useNotesMutator', () => {
  beforeEach(() => {
    // Two saves in a row must not share a millisecond, the rollback guard compares timestamps.
    let now = 5000;
    vi.spyOn(Date, 'now').mockImplementation(() => ++now);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createNote refused by the server note limit', () => {
    it('removes the optimistic note, restores the count and shows the note limit toast', async () => {
      const toastError = vi.spyOn(toast, 'error').mockImplementation(() => 'id');
      vi.spyOn(NoteService, 'createEncryptedNote').mockImplementation(async ({ id }) => ({
        note: note({ id: id ?? 'x' }),
        error: new NoteLimitError('Paket Free maksimal 50 catatan.'),
        isNetworkError: false,
      }));

      const { result } = renderHook(() => useHarness([note()], NO_ENCRYPTION));

      let created: Note | null = note();
      await act(async () => {
        created = await result.current.mutator.createNote('Baru', '');
      });

      expect(created).toBeNull();
      expect(result.current.notes.map((n) => n.id)).toEqual(['n1']);
      expect(result.current.totalNotesCount).toBe(1);
      expect(result.current.activeNoteId).toBeNull();
      expect(toastError).toHaveBeenCalledWith('Batas catatan gratis tercapai', {
        description: 'Paket Free maksimal 50 catatan. Silakan upgrade plan Anda untuk menambah catatan tanpa batas.',
      });
    });
  });

  describe('updateNote offline queue', () => {
    it('queues the encrypted title and content when the legacy key is active and the request throws', async () => {
      const encryptionKey = await crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      const encryption: EncryptionConfig = {
        isKeyReady: true,
        encryptionKey,
        encryptionSalt: new Uint8Array(16).fill(7),
        keyring: {},
      };
      vi.spyOn(notesApi, 'updateNote').mockRejectedValue(new Error('offline'));
      const enqueue = vi.spyOn(syncManager, 'enqueueOperation').mockResolvedValue(undefined);

      const { result } = renderHook(() => useHarness([note()], encryption));

      let saved: boolean | undefined;
      await act(async () => {
        saved = await result.current.mutator.updateNote('n1', {
          title: 'Secret title',
          content: 'Secret body',
        });
      });

      expect(saved).toBe(false);
      expect(enqueue).toHaveBeenCalledTimes(1);
      const [operation, noteId, userId, payload] = enqueue.mock.calls[0];
      expect(operation).toBe('update');
      expect(noteId).toBe('n1');
      expect(userId).toBe(USER_ID);
      expect(String(payload.title)).toMatch(/^v2\|/);
      expect(String(payload.content)).toMatch(/^v2\|/);
      expect(payload.encrypted).toBe(true);
      const stored = JSON.stringify(payload);
      expect(stored).not.toContain('Secret title');
      expect(stored).not.toContain('Secret body');
    });
  });

  describe('updateNote rollback', () => {
    it('keeps a newer edit when an older save fails after it', async () => {
      const first = deferred<{ error: unknown }>();
      vi.spyOn(notesApi, 'updateNote')
        .mockReturnValueOnce(first.promise as never)
        .mockResolvedValue({ data: null, error: null } as never);

      const { result } = renderHook(() => useHarness([note()], NO_ENCRYPTION));

      let firstSave!: Promise<boolean>;
      await act(async () => {
        firstSave = result.current.mutator.updateNote('n1', { title: 'First title' });
      });
      await act(async () => {
        await result.current.mutator.updateNote('n1', { content: 'Second content' });
      });
      expect(result.current.notes[0].content).toBe('Second content');

      await act(async () => {
        first.resolve({ error: { message: 'boom' } });
        await firstSave;
      });

      expect(result.current.notes[0].content).toBe('Second content');
    });

    it('restores only the fields of the failed save', async () => {
      const pending = deferred<{ error: unknown }>();
      vi.spyOn(notesApi, 'updateNote').mockReturnValue(pending.promise as never);

      const { result } = renderHook(() => useHarness([note()], NO_ENCRYPTION));

      let save!: Promise<boolean>;
      await act(async () => {
        save = result.current.mutator.updateNote('n1', { title: 'Failed title' });
      });
      // A change from elsewhere (for example a label edit) that leaves the timestamp alone.
      act(() => {
        result.current.setNotes((prev) => prev.map((n) => ({ ...n, labels: ['kept'] })));
      });

      await act(async () => {
        pending.resolve({ error: { message: 'boom' } });
        await save;
      });

      expect(result.current.notes[0].title).toBe('Original title');
      expect(result.current.notes[0].timestamp).toBe(1000);
      expect(result.current.notes[0].labels).toEqual(['kept']);
    });
  });

  describe('togglePinned', () => {
    it('sends alternating pin values when toggled twice in the same tick', async () => {
      const toggle = vi
        .spyOn(notesApi, 'toggleNotePinned')
        .mockResolvedValue({ data: null, error: null } as never);

      const { result } = renderHook(() => useHarness([note({ pinned: true })], NO_ENCRYPTION));

      // Not awaited inside act: the second toggle can only read its value after React renders.
      act(() => {
        void result.current.mutator.togglePinned('n1');
        void result.current.mutator.togglePinned('n1');
      });

      await waitFor(() => expect(toggle).toHaveBeenCalledTimes(2));
      expect(toggle.mock.calls.map((call) => call[2])).toEqual([false, true]);
      await waitFor(() => expect(result.current.notes[0].pinned).toBe(true));
    });

    it('does not call the API for a note that is not in the list', async () => {
      const toggle = vi
        .spyOn(notesApi, 'toggleNotePinned')
        .mockResolvedValue({ data: null, error: null } as never);

      const { result } = renderHook(() => useHarness([note()], NO_ENCRYPTION));

      await act(async () => {
        await result.current.mutator.togglePinned('missing');
      });

      expect(toggle).not.toHaveBeenCalled();
    });
  });
});
