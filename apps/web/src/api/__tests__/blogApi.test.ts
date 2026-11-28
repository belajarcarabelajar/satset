import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockRemove = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: {
      from: (bucket: string) => {
        mockFrom(bucket);
        return { remove: mockRemove };
      },
    },
  },
}));

import { blogApi } from '../blogApi';

describe('blogApi.deleteImage', () => {
  beforeEach(() => {
    mockRemove.mockReset();
    mockFrom.mockReset();
    mockRemove.mockResolvedValue({ data: [], error: null });
  });

  it('deletes a cover image stored under covers/', async () => {
    await blogApi.deleteImage('covers/a.webp');

    expect(mockFrom).toHaveBeenCalledWith('blog-images');
    expect(mockRemove).toHaveBeenCalledWith(['covers/a.webp']);
  });

  it('deletes an editor image stored under editor-uploads/', async () => {
    await blogApi.deleteImage('editor-uploads/123-b.png');

    expect(mockRemove).toHaveBeenCalledWith(['editor-uploads/123-b.png']);
  });

  it('deletes an image stored under a post UUID', async () => {
    const path = '0f8fad5b-d9cb-469f-a165-70867728950e/1-c.png';
    await blogApi.deleteImage(path);

    expect(mockRemove).toHaveBeenCalledWith([path]);
  });

  it.each(['../x', 'foo/x', 'covers', 'covers/../secret.png', 'covers/'])(
    'rejects %s without calling storage',
    async (path) => {
      await expect(blogApi.deleteImage(path)).rejects.toThrow(/Invalid image path/);
      expect(mockRemove).not.toHaveBeenCalled();
    },
  );
});
