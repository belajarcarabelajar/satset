import { describe, it, expect } from 'vitest';
import { getLevel, getRankTitle, formatValue } from '../levelUtils';

describe('getLevel', () => {
  it('should return level 1 with progress 0 for XP 0', () => {
    const result = getLevel(0);

    expect(result.level).toBe(1);
    expect(result.progress).toBe(0);
  });

  it('should return level 1 with progress 50 for XP 50', () => {
    const result = getLevel(50);

    expect(result.level).toBe(1);
    expect(result.progress).toBe(50);
  });

  it('should return level 2 at XP 100', () => {
    const result = getLevel(100);

    expect(result.level).toBe(2);
  });

  it('should return level 1 for negative XP', () => {
    const result = getLevel(-10);

    expect(result.level).toBe(1);
    expect(result.progress).toBe(0);
    expect(result.xpInLevel).toBe(0);
    expect(result.xpNeeded).toBe(100);
  });

  it('should return level 1 for NaN', () => {
    const result = getLevel(NaN);

    expect(result.level).toBe(1);
    expect(result.progress).toBe(0);
    expect(result.xpInLevel).toBe(0);
    expect(result.xpNeeded).toBe(100);
  });

  it('should cap at level 100 for very large XP', () => {
    const result = getLevel(999_999_999_999);

    expect(result.level).toBe(100);
    expect(result.progress).toBe(100);
  });
});

describe('getRankTitle', () => {
  it('should return "Pencatat Pemula" for level 1', () => {
    const result = getRankTitle(1);

    expect(result.title).toBe('Pencatat Pemula');
    expect(result.minLevel).toBe(1);
  });

  it('should return "Penulis Rajin" for level 6', () => {
    const result = getRankTitle(6);

    expect(result.title).toBe('Penulis Rajin');
  });

  it('should return "Dewa Kata" for level 76+', () => {
    const result = getRankTitle(76);

    expect(result.title).toBe('Dewa Kata');

    const result100 = getRankTitle(100);
    expect(result100.title).toBe('Dewa Kata');
  });
});

describe('formatValue', () => {
  it('should return small numbers as-is', () => {
    expect(formatValue(42)).toBe('42');
    expect(formatValue(999)).toBe('999');
  });

  it('should format 1000 as "1.0K"', () => {
    expect(formatValue(1000)).toBe('1.0K');
  });

  it('should format 1500 as "1.5K"', () => {
    expect(formatValue(1500)).toBe('1.5K');
  });

  it('should format 1000000 as "1.0M"', () => {
    expect(formatValue(1_000_000)).toBe('1.0M');
  });

  it('should format 0 as "0"', () => {
    expect(formatValue(0)).toBe('0');
  });
});
