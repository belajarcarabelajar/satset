import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockOn, mockSubscribe, mockSupabaseChannel, mockChannel } = vi.hoisted(() => {
  const mockOnFn = vi.fn();
  const mockSubscribeFn = vi.fn();
  const channel = {
    on: mockOnFn,
    subscribe: mockSubscribeFn,
  };
  return {
    mockOn: mockOnFn,
    mockSubscribe: mockSubscribeFn,
    mockChannel: channel,
    mockSupabaseChannel: vi.fn(() => channel)
  };
});

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    channel: mockSupabaseChannel,
  },
}));

import { createUserRealtimeChannel } from '../realtimeUtils';

describe('realtimeUtils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockOn.mockReturnValue(mockChannel);
    mockSubscribe.mockReturnValue(mockChannel);
    vi.stubEnv('DEV', 'true');
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });
  
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('creates channel and binds callbacks', () => {
    const onInsert = vi.fn();
    const onUpdate = vi.fn();
    const onDelete = vi.fn();

    createUserRealtimeChannel({
      userId: 'user-123',
      channelName: 'test_channel',
      table: 'test_table',
      events: { onInsert, onUpdate, onDelete },
    });

    expect(mockSupabaseChannel).toHaveBeenCalledWith('test_channel-user-123');
    
    // 3 calls to .on (INSERT, UPDATE, DELETE)
    expect(mockOn).toHaveBeenCalledTimes(3);
    
    // Check INSERT binding
    const insertCall = mockOn.mock.calls[0];
    expect(insertCall[0]).toBe('postgres_changes');
    expect(insertCall[1]).toEqual({ event: 'INSERT', schema: 'public', table: 'test_table', filter: 'user_id=eq.user-123' });
    
    // Check UPDATE binding
    const updateCall = mockOn.mock.calls[1];
    expect(updateCall[1]).toEqual({ event: 'UPDATE', schema: 'public', table: 'test_table', filter: 'user_id=eq.user-123' });
    
    // Check DELETE binding
    const deleteCall = mockOn.mock.calls[2];
    expect(deleteCall[1]).toEqual({ event: 'DELETE', schema: 'public', table: 'test_table', filter: 'user_id=eq.user-123' });
    
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
  });

  it('handles INSERT payload and dev logging', () => {
    const onInsert = vi.fn();
    createUserRealtimeChannel({
      userId: 'user-123',
      channelName: 'test',
      table: 'table',
      events: { onInsert },
    });

    const insertCallback = mockOn.mock.calls[0][2];
    insertCallback({ new: { id: 'new-id', name: 'test' } });
    
    expect(onInsert).toHaveBeenCalledWith({ id: 'new-id', name: 'test' });
    expect(console.log).toHaveBeenCalledWith('[Realtime] INSERT on table:', 'new-id');
  });

  it('handles UPDATE payload and dev logging', () => {
    const onUpdate = vi.fn();
    createUserRealtimeChannel({
      userId: 'user-123',
      channelName: 'test',
      table: 'table',
      events: { onUpdate },
    });

    const updateCallback = mockOn.mock.calls[1][2];
    updateCallback({ new: { id: 'upd-id', name: 'updated' } });
    
    expect(onUpdate).toHaveBeenCalledWith({ id: 'upd-id', name: 'updated' });
    expect(console.log).toHaveBeenCalledWith('[Realtime] UPDATE on table:', 'upd-id');
  });

  it('handles DELETE payload and dev logging', () => {
    const onDelete = vi.fn();
    createUserRealtimeChannel({
      userId: 'user-123',
      channelName: 'test',
      table: 'table',
      events: { onDelete },
    });

    const deleteCallback = mockOn.mock.calls[2][2];
    deleteCallback({ old: { id: 'del-id' } });
    
    expect(onDelete).toHaveBeenCalledWith({ id: 'del-id' });
    expect(console.log).toHaveBeenCalledWith('[Realtime] DELETE on table:', 'del-id');
  });

  it('handles subscription status updates in DEV mode', () => {
    createUserRealtimeChannel({
      userId: 'user-123',
      channelName: 'test',
      table: 'table',
    });

    const subscribeCallback = mockSubscribe.mock.calls[0][0];
    
    subscribeCallback('SUBSCRIBED');
    expect(console.log).toHaveBeenCalledWith('[Realtime] ✅ test-user-123 active');
    
    subscribeCallback('CHANNEL_ERROR');
    expect(console.log).toHaveBeenCalledWith('[Realtime] ❌ test-user-123 error');
    
    subscribeCallback('TIMED_OUT');
    expect(console.log).toHaveBeenCalledWith('[Realtime] ⚠️ test-user-123 timed out');
  });
});
