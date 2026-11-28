import { describe, it, expect } from 'vitest';
import {
  generateToken,
  getTokenPreview,
  hashToken,
  isExpired,
  getDaysRemaining,
  createExpiryDate,
} from '@/utils/apiKeyUtils';

// ============================================================
// generateToken
// ============================================================
describe('generateToken', () => {
  it('should produce a token with satset_sk_ prefix and 64 hex chars', () => {
    const token = generateToken();
    expect(token).toMatch(/^satset_sk_[a-f0-9]{64}$/);
  });

  it('should generate unique tokens across 100 calls', () => {
    const tokens = new Set(Array.from({ length: 100 }, () => generateToken()));
    expect(tokens.size).toBe(100);
  });
});

// ============================================================
// getTokenPreview
// ============================================================
describe('getTokenPreview', () => {
  it('should return the last 4 characters', () => {
    expect(getTokenPreview('stk_abc123def456')).toBe('f456');
  });

  it('should handle strings shorter than 4 chars', () => {
    expect(getTokenPreview('ab')).toBe('ab');
  });
});

// ============================================================
// hashToken
// ============================================================
describe('hashToken', () => {
  it('should return a 64-character hex string (SHA-256)', async () => {
    const hash = await hashToken('stk_test123');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('should be deterministic — same input yields same hash', async () => {
    const hash1 = await hashToken('stk_test123');
    const hash2 = await hashToken('stk_test123');
    expect(hash1).toBe(hash2);
  });

  it('should produce different hashes for different inputs', async () => {
    const hash1 = await hashToken('stk_aaa');
    const hash2 = await hashToken('stk_bbb');
    expect(hash1).not.toBe(hash2);
  });
});

// ============================================================
// isExpired
// ============================================================
describe('isExpired', () => {
  it('should return false when expires_at is null (legacy key)', () => {
    expect(isExpired(null)).toBe(false);
  });

  it('should return true for a date in the past', () => {
    expect(isExpired('2020-01-01T00:00:00Z')).toBe(true);
  });

  it('should return false for a date one year in the future', () => {
    const future = new Date();
    future.setFullYear(future.getFullYear() + 1);
    expect(isExpired(future.toISOString())).toBe(false);
  });

  it('should return true for a date 1 second in the past', () => {
    const justPassed = new Date(Date.now() - 1000);
    expect(isExpired(justPassed.toISOString())).toBe(true);
  });
});

// ============================================================
// getDaysRemaining
// ============================================================
describe('getDaysRemaining', () => {
  it('should return null when input is null', () => {
    expect(getDaysRemaining(null)).toBeNull();
  });

  it('should return ~30 for a date 30 days in the future', () => {
    const future = new Date();
    future.setDate(future.getDate() + 30);
    const days = getDaysRemaining(future.toISOString());
    expect(days).toBeGreaterThanOrEqual(29);
    expect(days).toBeLessThanOrEqual(31);
  });

  it('should return negative or zero for a past date', () => {
    const past = new Date();
    past.setDate(past.getDate() - 5);
    const days = getDaysRemaining(past.toISOString());
    expect(days!).toBeLessThanOrEqual(0);
  });
});

// ============================================================
// createExpiryDate
// ============================================================
describe('createExpiryDate', () => {
  it('should default to ~90 days from now', () => {
    const expiry = createExpiryDate();
    const diff = Math.round(
      (new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    expect(diff).toBeGreaterThanOrEqual(89);
    expect(diff).toBeLessThanOrEqual(91);
  });

  it('should accept a custom number of days', () => {
    const expiry = createExpiryDate(30);
    const diff = Math.round(
      (new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24),
    );
    expect(diff).toBeGreaterThanOrEqual(29);
    expect(diff).toBeLessThanOrEqual(31);
  });

  it('should return a valid ISO 8601 string', () => {
    const expiry = createExpiryDate();
    expect(new Date(expiry).toISOString()).toBe(expiry);
  });
});
