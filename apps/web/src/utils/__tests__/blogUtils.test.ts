import { describe, it, expect } from 'vitest';
import { calculateReadingTime, formatBlogDate } from '../blogUtils';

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

describe('formatBlogDate', () => {
  it('should format a date string', () => {
    const result = formatBlogDate('2025-01-15T10:00:00Z');
    expect(result).toContain('January');
    expect(result).toContain('15');
    expect(result).toContain('2025');
  });
});
