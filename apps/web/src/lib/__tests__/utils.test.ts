import { describe, it, expect } from 'vitest';
import { formatRelativeTime } from '../utils';

describe('formatRelativeTime', () => {
  it('should return "Baru saja" for times less than 60 seconds ago', () => {
    const now = new Date();
    const fewSecondsAgo = new Date(now.getTime() - 30 * 1000);
    expect(formatRelativeTime(fewSecondsAgo)).toBe('Baru saja');
  });

  it('should return minutes for times less than 60 minutes ago', () => {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    expect(formatRelativeTime(fiveMinutesAgo)).toBe('5 menit lalu');
    
    const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);
    expect(formatRelativeTime(thirtyMinutesAgo)).toBe('30 menit lalu');
  });

  it('should return hours for times less than 24 hours ago', () => {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoHoursAgo)).toBe('2 jam lalu');
    
    const tenHoursAgo = new Date(now.getTime() - 10 * 60 * 60 * 1000);
    expect(formatRelativeTime(tenHoursAgo)).toBe('10 jam lalu');
  });

  it('should return "Kemarin" for exactly 1 day ago', () => {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(oneDayAgo)).toBe('Kemarin');
  });

  it('should return days for times less than 7 days ago', () => {
    const now = new Date();
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(threeDaysAgo)).toBe('3 hari lalu');
  });

  it('should return weeks for times less than 30 days ago', () => {
    const now = new Date();
    const twoWeeksAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoWeeksAgo)).toBe('2 minggu lalu');
  });

  it('should return months for times less than 365 days ago', () => {
    const now = new Date();
    const twoMonthsAgo = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoMonthsAgo)).toBe('2 bulan lalu');
  });

  it('should return years for times more than 365 days ago', () => {
    const now = new Date();
    const oneYearAgo = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(oneYearAgo)).toBe('1 tahun lalu');
    
    const twoYearsAgo = new Date(now.getTime() - 730 * 24 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoYearsAgo)).toBe('2 tahun lalu');
  });

  it('should handle ISO string input', () => {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);
    expect(formatRelativeTime(fiveMinutesAgo.toISOString())).toBe('5 menit lalu');
  });

  it('should handle Date object input', () => {
    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    expect(formatRelativeTime(twoHoursAgo)).toBe('2 jam lalu');
  });
});
