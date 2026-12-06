import { describe, it, expect, vi, beforeEach } from 'vitest';
import { forumApi } from '../forumApi';

const mockInsert = vi.fn();
const mockFrom = vi.fn();
vi.mock('../client', () => ({
  api: {
    from: (table: string) => {
      mockFrom(table);
      return { insert: mockInsert };
    },
  },
}));

describe('forumApi.insertReply', () => {
  beforeEach(() => {
    mockInsert.mockReset().mockResolvedValue({ data: null, error: null });
    mockFrom.mockReset();
  });

  it('inserts the reply without a user id, leaving the owner to the server session', async () => {
    const attachments = [{ name: 'a.webp', url: '/api/storage/forum-attachments/abc.def/a.webp', type: 'image/webp', size: 10 }];

    await forumApi.insertReply('thread-1', 'Halo semua', attachments);

    expect(mockFrom).toHaveBeenCalledWith('forum_replies');
    const payload = mockInsert.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('user_id');
    expect(payload).toEqual({ thread_id: 'thread-1', content: 'Halo semua', attachments });
  });

  it('sends an empty attachment list when none are given', async () => {
    await forumApi.insertReply('thread-1', 'Halo semua');

    expect(mockInsert.mock.calls[0][0]).toEqual({ thread_id: 'thread-1', content: 'Halo semua', attachments: [] });
  });
});
