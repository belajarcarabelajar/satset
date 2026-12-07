import { describe, it, expect } from 'vitest';
import { rateLimitMessage } from '../rateLimitMessage';

const SERVER_TEXT = 'Too many attempts. Try again later.';

describe('rateLimitMessage', () => {
  it('says "beberapa menit" for a rate_limited error without retryAfter', () => {
    expect(rateLimitMessage({ message: SERVER_TEXT, code: 'rate_limited' })).toBe(
      'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.',
    );
  });

  it('rounds retryAfter seconds up to whole minutes', () => {
    expect(rateLimitMessage({ message: SERVER_TEXT, code: 'rate_limited', retryAfter: 61 })).toBe(
      'Terlalu banyak percobaan. Coba lagi dalam 2 menit.',
    );
    expect(rateLimitMessage({ message: SERVER_TEXT, code: 'rate_limited', retryAfter: 900 })).toBe(
      'Terlalu banyak percobaan. Coba lagi dalam 15 menit.',
    );
  });

  it('relies on the code, not on the server text', () => {
    expect(rateLimitMessage({ message: SERVER_TEXT })).toBeNull();
  });

  it('returns null for other errors', () => {
    expect(rateLimitMessage({ message: 'Invalid credentials', code: 'invalid_credentials' })).toBeNull();
    expect(rateLimitMessage({ message: 'wrong', code: 'wrong_password' })).toBeNull();
  });
});
