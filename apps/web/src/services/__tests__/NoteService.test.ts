import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock Supabase client before importing modules that depend on it
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {},
}));

import { NoteService, EncryptionUnavailableError, NoteLimitError } from '../NoteService';
import { notesApi } from '@/api/notesApi';
import { syncManager } from '@/lib/syncManager';

const USER_ID = 'user-1';
const NOTE_ID = 'note-1';

type InsertResult = Awaited<ReturnType<typeof notesApi.insertNote>>;

function insertResult(error: { message: string } | null): InsertResult {
  return { data: null, error } as unknown as InsertResult;
}

function createNote() {
  return NoteService.createEncryptedNote({
    id: NOTE_ID,
    timestamp: 1000,
    userId: USER_ID,
    rawTitle: 'Judul',
    rawContent: 'Isi',
  });
}

describe('NoteService.createEncryptedNote offline queue', () => {
  let callOrder: string[];

  beforeEach(() => {
    callOrder = [];
    vi.spyOn(syncManager, 'putLocalNote').mockImplementation(async () => {
      callOrder.push('putLocalNote');
    });
    vi.spyOn(syncManager, 'enqueueOperation').mockImplementation(async () => {
      callOrder.push('enqueueOperation');
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('queues the new note before the insert request is answered', async () => {
    const insert = vi.spyOn(notesApi, 'insertNote').mockImplementation(() => {
      callOrder.push('insertNote');
      // The tab is closed mid-request: the server never answers.
      return new Promise<InsertResult>(() => {});
    });

    void createNote();
    await vi.waitFor(() => expect(insert).toHaveBeenCalledTimes(1));

    expect(syncManager.enqueueOperation).toHaveBeenCalledTimes(1);
    expect(syncManager.enqueueOperation).toHaveBeenCalledWith(
      'create',
      NOTE_ID,
      USER_ID,
      expect.objectContaining({ id: NOTE_ID, user_id: USER_ID, title: 'Judul', content: 'Isi', timestamp: 1000 })
    );
    expect(callOrder).toEqual(['putLocalNote', 'enqueueOperation', 'insertNote']);
  });

  it('removes the queue entry once the server confirms the insert', async () => {
    const dequeue = vi.spyOn(syncManager, 'dequeueOperation').mockResolvedValue(true);
    vi.spyOn(notesApi, 'insertNote').mockResolvedValue(insertResult(null));
    vi.spyOn(Date, 'now').mockReturnValue(5000);

    const { error } = await createNote();

    expect(error).toBeNull();
    expect(dequeue).toHaveBeenCalledTimes(1);
    expect(dequeue).toHaveBeenCalledWith(NOTE_ID, 5000);
  });

  it('keeps the queue entry when the insert fails', async () => {
    const dequeue = vi.spyOn(syncManager, 'dequeueOperation').mockResolvedValue(true);
    vi.spyOn(notesApi, 'insertNote').mockResolvedValue(insertResult({ message: 'network down' }));

    const { error, isNetworkError } = await createNote();

    expect(error?.message).toBe('network down');
    expect(isNetworkError).toBe(true);
    expect(syncManager.enqueueOperation).toHaveBeenCalledTimes(1);
    expect(dequeue).not.toHaveBeenCalled();
  });

  it('rolls back the local row and the queue entry when the server refuses with note_limit', async () => {
    const dequeue = vi.spyOn(syncManager, 'dequeueOperation').mockResolvedValue(true);
    const deleteLocal = vi.spyOn(syncManager, 'deleteLocalNote').mockResolvedValue();
    vi.spyOn(notesApi, 'insertNote').mockResolvedValue(
      insertResult({ message: 'Paket Free maksimal 50 catatan.', code: 'note_limit' } as { message: string })
    );

    const { error, isNetworkError } = await createNote();

    expect(error).toBeInstanceOf(NoteLimitError);
    expect(isNetworkError).toBe(false);
    expect(deleteLocal).toHaveBeenCalledWith(NOTE_ID);
    expect(dequeue).toHaveBeenCalledTimes(1);
    expect(dequeue.mock.calls[0][0]).toBe(NOTE_ID);
  });

  it('queues nothing when the note cannot be encrypted', async () => {
    const insert = vi.spyOn(notesApi, 'insertNote').mockResolvedValue(insertResult(null));

    const { error } = await NoteService.createEncryptedNote({
      id: NOTE_ID,
      userId: USER_ID,
      rawTitle: 'Judul',
      keyId: 'key-1',
      dek: null,
    });

    expect(error).toBeInstanceOf(EncryptionUnavailableError);
    expect(syncManager.enqueueOperation).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });
});
