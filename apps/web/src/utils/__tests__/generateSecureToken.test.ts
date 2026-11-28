import { describe, it, expect } from 'vitest';
import { generateSecureToken } from '../generateSecureToken';

describe('generateSecureToken', () => {
  const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

  it('should return a token of default length 24', () => {
    const token = generateSecureToken();

    expect(token).toHaveLength(24);
  });

  it('should return a token of custom length', () => {
    const token = generateSecureToken(10);

    expect(token).toHaveLength(10);
  });

  it('should only contain lowercase alphanumeric characters', () => {
    const token = generateSecureToken(100);

    expect(token).toMatch(/^[a-z0-9]+$/);
  });

  it('should produce different tokens on successive calls', () => {
    const token1 = generateSecureToken();
    const token2 = generateSecureToken();

    expect(token1).not.toBe(token2);
  });

  it('should return an empty string for zero length', () => {
    const token = generateSecureToken(0);

    expect(token).toBe('');
  });

  it('should use only characters from the expected alphabet', () => {
    const token = generateSecureToken(200);

    for (const char of token) {
      expect(ALPHABET).toContain(char);
    }
  });
});
