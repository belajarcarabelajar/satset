import { renderHook } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Hoisted mocks (must be declared before any vi.mock calls) ──────────────
const {
  mockChannel,
  mockOn,
  mockSubscribe,
  mockRemoveChannel,
} = vi.hoisted(() => {
  const mChannel = vi.fn();
  const mOn = vi.fn();
  const mSubscribe = vi.fn();
  const mRemoveChannel = vi.fn();

  // Each .on() call returns the same chain object so calls can be chained
  const channelChain = {
    on: mOn,
    subscribe: mSubscribe,
    unsubscribe: vi.fn(),
  };
  mOn.mockReturnValue(channelChain);
  mChannel.mockReturnValue(channelChain);
  mSubscribe.mockReturnValue(channelChain);

  return {
    mockChannel: mChannel,
    mockOn: mOn,
    mockSubscribe: mSubscribe,
    mockRemoveChannel: mRemoveChannel,
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: mockChannel,
    removeChannel: mockRemoveChannel,
  },
}));

import { useRealtimeNotes } from '../useRealtimeNotes';
import type { RealtimeNotePayload } from '../useRealtimeNotes';

const MOCK_USER_ID = 'user-abc-123';

function makePayload(overrides: Partial<RealtimeNotePayload> = {}): RealtimeNotePayload {
  return {
    id: 'note-1',
    user_id: MOCK_USER_ID,
    title: 'Test Note',
    content: 'Test content',
    timestamp: Date.now(),
    pinned: false,
    labels: [],
    archived: false,
    encrypted: false,
    ...overrides,
  };
}

describe('useRealtimeNotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Re-setup chain after clearAllMocks
    const channelChain = {
      on: mockOn,
      subscribe: mockSubscribe,
      unsubscribe: vi.fn(),
    };
    mockOn.mockReturnValue(channelChain);
    mockChannel.mockReturnValue(channelChain);
    mockSubscribe.mockReturnValue(channelChain);
  });

  it('should NOT subscribe when userId is undefined', () => {
    renderHook(() =>
      useRealtimeNotes({ userId: undefined })
    );
    expect(mockChannel).not.toHaveBeenCalled();
  });

  it('should open a channel scoped to the user when userId is provided', () => {
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID })
    );
    expect(mockChannel).toHaveBeenCalledWith(`notes-${MOCK_USER_ID}`);
    expect(mockOn).toHaveBeenCalledTimes(3); // INSERT, UPDATE, DELETE
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
  });

  it('should register INSERT, UPDATE, DELETE listeners', () => {
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID })
    );

    const onCalls = mockOn.mock.calls;
    const events = onCalls.map((call) => call[1]?.event);
    expect(events).toContain('INSERT');
    expect(events).toContain('UPDATE');
    expect(events).toContain('DELETE');
  });

  it('should call onInsert callback when INSERT event fires', () => {
    const onInsert = vi.fn();
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID, onInsert })
    );

    // Find the INSERT handler and invoke it
    const insertCall = mockOn.mock.calls.find((c) => c[1]?.event === 'INSERT');
    const insertHandler = insertCall?.[2];
    expect(insertHandler).toBeDefined();

    const payload = makePayload();
    insertHandler({ new: payload });

    expect(onInsert).toHaveBeenCalledWith(payload);
  });

  it('should call onUpdate callback when UPDATE event fires', () => {
    const onUpdate = vi.fn();
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID, onUpdate })
    );

    const updateCall = mockOn.mock.calls.find((c) => c[1]?.event === 'UPDATE');
    const updateHandler = updateCall?.[2];
    expect(updateHandler).toBeDefined();

    const payload = makePayload({ title: 'Updated Title' });
    updateHandler({ new: payload });

    expect(onUpdate).toHaveBeenCalledWith(payload);
  });

  it('should call onDelete callback with the note id when DELETE event fires', () => {
    const onDelete = vi.fn();
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID, onDelete })
    );

    const deleteCall = mockOn.mock.calls.find((c) => c[1]?.event === 'DELETE');
    const deleteHandler = deleteCall?.[2];
    expect(deleteHandler).toBeDefined();

    deleteHandler({ old: { id: 'note-to-delete' } });

    expect(onDelete).toHaveBeenCalledWith('note-to-delete');
  });

  it('should NOT call onDelete when deleted payload has no id', () => {
    const onDelete = vi.fn();
    renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID, onDelete })
    );

    const deleteCall = mockOn.mock.calls.find((c) => c[1]?.event === 'DELETE');
    const deleteHandler = deleteCall?.[2];

    deleteHandler({ old: {} });

    expect(onDelete).not.toHaveBeenCalled();
  });

  it('should call supabase.removeChannel on unmount', () => {
    const { unmount } = renderHook(() =>
      useRealtimeNotes({ userId: MOCK_USER_ID })
    );

    unmount();

    expect(mockRemoveChannel).toHaveBeenCalledTimes(1);
  });

  it('should re-subscribe when userId changes', () => {
    const { rerender } = renderHook(
      ({ userId }: { userId: string }) => useRealtimeNotes({ userId }),
      { initialProps: { userId: 'user-1' } }
    );

    expect(mockChannel).toHaveBeenCalledWith('notes-user-1');
    vi.clearAllMocks();
    const channelChain = { on: mockOn, subscribe: mockSubscribe, unsubscribe: vi.fn() };
    mockOn.mockReturnValue(channelChain);
    mockChannel.mockReturnValue(channelChain);
    mockSubscribe.mockReturnValue(channelChain);

    rerender({ userId: 'user-2' });

    expect(mockRemoveChannel).toHaveBeenCalledTimes(1); // old channel cleaned up
    expect(mockChannel).toHaveBeenCalledWith('notes-user-2');
  });
});
