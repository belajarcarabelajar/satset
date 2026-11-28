import { describe, it, expect } from 'vitest';
import { queryKeys } from '../queryKeys';

describe('queryKeys.blog', () => {
  it('should generate post list keys with page number', () => {
    expect(queryKeys.blog.posts(1)).toEqual(['blog', 'posts', 1]);
    expect(queryKeys.blog.posts(2)).toEqual(['blog', 'posts', 2]);
  });

  it('should generate single post key by slug', () => {
    expect(queryKeys.blog.post('my-post')).toEqual(['blog', 'post', 'my-post']);
  });

  it('should have static categories key', () => {
    expect(queryKeys.blog.categories).toEqual(['blog', 'categories']);
  });

  it('should generate category key by slug', () => {
    expect(queryKeys.blog.category('tech')).toEqual(['blog', 'category', 'tech']);
  });

  it('should have static tags key', () => {
    expect(queryKeys.blog.tags).toEqual(['blog', 'tags']);
  });

  it('should generate tag key by slug', () => {
    expect(queryKeys.blog.tag('react')).toEqual(['blog', 'tag', 'react']);
  });

  it('should generate related posts key by post ID', () => {
    expect(queryKeys.blog.related('123')).toEqual(['blog', 'related', '123']);
  });

  it('should generate search key with query and page', () => {
    expect(queryKeys.blog.search('react', 1)).toEqual(['blog', 'search', 'react', 1]);
    expect(queryKeys.blog.search('typescript')).toEqual(['blog', 'search', 'typescript', undefined]);
  });

  it('should generate admin key with status and page', () => {
    expect(queryKeys.blog.admin('draft', 1)).toEqual(['blog', 'admin', 'draft', 1]);
  });

  it('should generate trash key with page', () => {
    expect(queryKeys.blog.trash(1)).toEqual(['blog', 'trash', 1]);
  });
});
