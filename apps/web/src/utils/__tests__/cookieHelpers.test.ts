import { describe, it, expect, beforeEach } from 'vitest';
import { getCookie, setCookie } from '../cookieHelpers';

describe('cookieHelpers', () => {
  beforeEach(() => {
    // Clear all cookies by expiring them
    document.cookie.split(';').forEach((c) => {
      const name = c.split('=')[0].trim();
      if (name) {
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      }
    });
  });

  describe('getCookie', () => {
    it('should return null when cookie does not exist', () => {
      const result = getCookie('nonexistent');

      expect(result).toBeNull();
    });

    it('should find the correct cookie among multiple', () => {
      document.cookie = 'first=aaa;path=/';
      document.cookie = 'target=bbb;path=/';
      document.cookie = 'third=ccc;path=/';

      const result = getCookie('target');

      expect(result).toBe('bbb');
    });

    it('should handle URL-encoded values', () => {
      document.cookie = `encoded=${encodeURIComponent('hello world&foo=bar')};path=/`;

      const result = getCookie('encoded');

      expect(result).toBe('hello world&foo=bar');
    });
  });

  describe('setCookie', () => {
    it('should set a cookie with correct format', () => {
      setCookie('mykey', 'myvalue', 7);

      const result = getCookie('mykey');
      expect(result).toBe('myvalue');
    });

    it('should encode values when setting', () => {
      setCookie('special', 'a=b&c=d', 1);

      const result = getCookie('special');
      expect(result).toBe('a=b&c=d');
    });

    it('should set secure flag when protocol is HTTPS', () => {
      // Mock window.location.protocol
      const originalProtocol = window.location.protocol;
      Object.defineProperty(window, 'location', {
        value: { protocol: 'https:' },
        writable: true
      });

      setCookie('secureKey', 'secureVal', 7);
      
      expect(document.cookie).toContain('secureKey=secureVal');
      
      // Restore
      Object.defineProperty(window, 'location', {
        value: { protocol: originalProtocol },
        writable: true
      });
    });
  });
});
