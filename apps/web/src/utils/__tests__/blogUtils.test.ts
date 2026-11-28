import { describe, it, expect } from 'vitest';
import {
  calculateReadingTime,
  generateSlug,
  formatBlogDate,
  truncateText,
} from '../blogUtils';

describe('calculateReadingTime', () => {
  it('should return 1 for empty string', () => {
    expect(calculateReadingTime('')).toBe(1);
  });

  it('should return 1 for whitespace-only string', () => {
    expect(calculateReadingTime('   ')).toBe(1);
  });

  it('should return 1 for short content', () => {
    expect(calculateReadingTime('Hello world')).toBe(1);
  });

  it('should return 5 for ~1000 words', () => {
    const words = Array(1000).fill('word').join(' ');
    expect(calculateReadingTime(words)).toBe(5);
  });

  it('should return 1 for exactly 200 words', () => {
    const words = Array(200).fill('word').join(' ');
    expect(calculateReadingTime(words)).toBe(1);
  });

  it('should ceil the result', () => {
    const words = Array(201).fill('word').join(' ');
    expect(calculateReadingTime(words)).toBe(2);
  });
});

describe('generateSlug', () => {
  it('should convert title to lowercase slug', () => {
    expect(generateSlug('Hello World')).toBe('hello-world');
  });

  it('should remove special characters', () => {
    expect(generateSlug('Hello! World?')).toBe('hello-world');
  });

  it('should collapse multiple hyphens', () => {
    expect(generateSlug('Hello   World')).toBe('hello-world');
  });

  it('should trim leading and trailing hyphens', () => {
    expect(generateSlug(' Hello World ')).toBe('hello-world');
  });

  it('should return a non-empty fallback slug for empty string', () => {
    const result = generateSlug('');
    expect(result.length).toBeGreaterThan(0);
    expect(result.startsWith('post-')).toBe(true);
  });

  it('should handle mixed content', () => {
    expect(generateSlug('My Blog Post: A Great Title!')).toBe('my-blog-post-a-great-title');
  });

  it('should preserve non-Latin Unicode characters', () => {
    const result = generateSlug('Belajar Menulis Catatan');
    expect(result).toBe('belajar-menulis-catatan');
  });

  it('should strip diacritics from accented characters', () => {
    expect(generateSlug('café résumé')).toBe('cafe-resume');
  });
});

describe('formatBlogDate', () => {
  it('should format a date string', () => {
    const result = formatBlogDate('2025-01-15T10:00:00Z');
    expect(result).toContain('January');
    expect(result).toContain('15');
    expect(result).toContain('2025');
  });
});

describe('truncateText', () => {
  it('should not truncate short text', () => {
    expect(truncateText('Hello', 10)).toBe('Hello');
  });

  it('should truncate long text with ellipsis', () => {
    const result = truncateText('Hello World, this is a long text', 11);
    expect(result.length).toBeLessThanOrEqual(12); // 11 + ellipsis char
    expect(result).toContain('…');
  });

  it('should handle exact length text', () => {
    expect(truncateText('Hello', 5)).toBe('Hello');
  });
});
