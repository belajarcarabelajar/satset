import { describe, it, expect } from 'vitest';
import { blogSlugSchema, blogPostInsertSchema, blogPostUpdateSchema } from '../blogValidation';

describe('blogSlugSchema', () => {
  it('should accept a valid slug', () => {
    expect(blogSlugSchema.safeParse('my-blog-post').success).toBe(true);
    expect(blogSlugSchema.safeParse('hello-world-123').success).toBe(true);
    expect(blogSlugSchema.safeParse('a').success).toBe(true);
  });

  it('should reject slugs with uppercase letters', () => {
    expect(blogSlugSchema.safeParse('My-Post').success).toBe(false);
    expect(blogSlugSchema.safeParse('MyPost').success).toBe(false);
  });

  it('should reject slugs with spaces', () => {
    expect(blogSlugSchema.safeParse('my post').success).toBe(false);
  });

  it('should reject slugs with special characters', () => {
    expect(blogSlugSchema.safeParse('my_post').success).toBe(false);
    expect(blogSlugSchema.safeParse('my/post').success).toBe(false);
    expect(blogSlugSchema.safeParse('my.post').success).toBe(false);
  });

  it('should reject slugs with leading or trailing hyphens', () => {
    expect(blogSlugSchema.safeParse('-my-post').success).toBe(false);
    expect(blogSlugSchema.safeParse('my-post-').success).toBe(false);
  });

  it('should reject empty slug', () => {
    expect(blogSlugSchema.safeParse('').success).toBe(false);
  });

  it('should reject slug exceeding 255 characters', () => {
    expect(blogSlugSchema.safeParse('a'.repeat(256)).success).toBe(false);
    expect(blogSlugSchema.safeParse('a'.repeat(255)).success).toBe(true);
  });
});

describe('blogPostInsertSchema', () => {
  const validPost = {
    title: 'Test Post',
    slug: 'test-post',
    content: 'Some content here.',
    author_id: '00000000-0000-0000-0000-000000000001',
  };

  it('should accept a minimal valid post', () => {
    expect(blogPostInsertSchema.safeParse(validPost).success).toBe(true);
  });

  it('should reject missing title', () => {
    const { title: _, ...rest } = validPost;
    expect(blogPostInsertSchema.safeParse(rest).success).toBe(false);
  });

  it('should reject empty title', () => {
    expect(blogPostInsertSchema.safeParse({ ...validPost, title: '' }).success).toBe(false);
  });

  it('should reject title exceeding 500 characters', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, title: 'a'.repeat(501) }).success
    ).toBe(false);
  });

  it('should reject missing slug', () => {
    const { slug: _, ...rest } = validPost;
    expect(blogPostInsertSchema.safeParse(rest).success).toBe(false);
  });

  it('should reject invalid slug format', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, slug: 'Invalid Slug' }).success
    ).toBe(false);
  });

  it('should reject missing content', () => {
    const { content: _, ...rest } = validPost;
    expect(blogPostInsertSchema.safeParse(rest).success).toBe(false);
  });

  it('should reject missing author_id', () => {
    const { author_id: _, ...rest } = validPost;
    expect(blogPostInsertSchema.safeParse(rest).success).toBe(false);
  });

  it('should reject non-UUID author_id', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, author_id: 'not-a-uuid' }).success
    ).toBe(false);
  });

  it('should reject invalid featured_image URL', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, featured_image: 'not-a-url' }).success
    ).toBe(false);
  });

  it('should accept valid featured_image URL', () => {
    expect(
      blogPostInsertSchema.safeParse({
        ...validPost,
        featured_image: 'https://example.com/image.jpg',
      }).success
    ).toBe(true);
  });

  it('should accept valid optional category_id UUID', () => {
    expect(
      blogPostInsertSchema.safeParse({
        ...validPost,
        category_id: '00000000-0000-0000-0000-000000000002',
      }).success
    ).toBe(true);
  });

  it('should reject non-UUID category_id', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, category_id: 'not-a-uuid' }).success
    ).toBe(false);
  });

  it('should accept valid published_at ISO 8601 datetime', () => {
    expect(
      blogPostInsertSchema.safeParse({
        ...validPost,
        published_at: '2026-02-24T06:14:15.000Z',
      }).success
    ).toBe(true);
  });

  it('should reject invalid published_at string', () => {
    expect(
      blogPostInsertSchema.safeParse({
        ...validPost,
        published_at: 'not-a-date',
      }).success
    ).toBe(false);
  });

  it('should reject excerpt exceeding 500 characters', () => {
    expect(
      blogPostInsertSchema.safeParse({ ...validPost, excerpt: 'x'.repeat(501) }).success
    ).toBe(false);
  });
});

describe('blogPostUpdateSchema', () => {
  it('should accept an empty update object', () => {
    expect(blogPostUpdateSchema.safeParse({}).success).toBe(true);
  });

  it('should accept a partial update', () => {
    expect(blogPostUpdateSchema.safeParse({ title: 'New Title' }).success).toBe(true);
  });

  it('should reject an invalid slug in update', () => {
    expect(blogPostUpdateSchema.safeParse({ slug: 'INVALID SLUG' }).success).toBe(false);
  });

  it('should accept null category_id in update', () => {
    expect(blogPostUpdateSchema.safeParse({ category_id: null }).success).toBe(true);
  });

  it('should reject non-UUID category_id in update', () => {
    expect(
      blogPostUpdateSchema.safeParse({ category_id: 'bad-id' }).success
    ).toBe(false);
  });

  it('should accept null for fields an editor can clear', () => {
    const cleared = {
      excerpt: null,
      featured_image: null,
      meta_title: null,
      meta_description: null,
      category_id: null,
    };
    const parsed = blogPostUpdateSchema.safeParse(cleared);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data).toEqual(cleared);
  });
});

describe('blogPostUpdateSchema updated_by', () => {
  it('drops updated_by, which the server sets from the session', () => {
    const parsed = blogPostUpdateSchema.parse({ title: 'Judul', updated_by: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' });
    expect(parsed).not.toHaveProperty('updated_by');
  });
});
