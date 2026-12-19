import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BlogCover } from '@/components/blog/BlogCover';

describe('BlogCover', () => {
  it('keeps the sized frame when a card cover fails, so the cards below do not jump', () => {
    const { container } = render(
      <BlogCover cover="/api/storage/blog/x.webp" alt="Post" className="aspect-video" keepFrameOnError />,
    );
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.firstElementChild?.className).toContain('aspect-video');
  });

  it('drops the whole block when a post-page cover fails', () => {
    const { container } = render(
      <BlogCover cover="/api/storage/blog/x.webp" alt="Post" className="rounded-lg mb-8" />,
    );
    fireEvent.error(container.querySelector('img')!);
    expect(container.firstElementChild).toBeNull();
  });
});
