import { describe, it, expect, vi, beforeEach } from 'vitest';

const calls: Array<[string, unknown[]]> = [];

vi.mock('@/integrations/supabase/client', () => {
  const chain: Record<string, unknown> = {};
  for (const method of ['select', 'delete', 'eq', 'in', 'order', 'limit']) {
    chain[method] = (...args: unknown[]) => {
      calls.push([method, args]);
      return chain;
    };
  }
  chain.then = (onfulfilled?: (value: unknown) => unknown) =>
    Promise.resolve({ data: null, error: null }).then(onfulfilled);
  return {
    supabase: {
      from: (table: string) => {
        calls.push(['from', [table]]);
        return chain;
      },
    },
  };
});

import { telegramApi } from '../telegramApi';

describe('telegramApi.deleteAllTelegramInboxItems', () => {
  beforeEach(() => {
    calls.length = 0;
  });

  it('deletes only the inbox ids the user saw, scoped to the user', async () => {
    const { error } = await telegramApi.deleteAllTelegramInboxItems('user-1', ['a', 'b']);

    expect(error).toBeNull();
    expect(calls).toContainEqual(['from', ['telegram_inbox']]);
    expect(calls).toContainEqual(['delete', []]);
    expect(calls).toContainEqual(['in', ['id', ['a', 'b']]]);
    expect(calls).toContainEqual(['eq', ['user_id', 'user-1']]);
  });

  it('sends no request when there is nothing on screen', async () => {
    const { error } = await telegramApi.deleteAllTelegramInboxItems('user-1', []);

    expect(error).toBeNull();
    expect(calls).toHaveLength(0);
  });
});
