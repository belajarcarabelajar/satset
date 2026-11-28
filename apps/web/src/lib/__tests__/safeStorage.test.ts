import { describe, it, expect, beforeEach, vi } from 'vitest';
import { safeStorage } from '../safeStorage';

// Create a minimal localStorage mock for this suite
const mockStorage = (() => {
  let store: Record<string, string> = {};
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value.toString();
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
  };
})();

Object.defineProperty(window, 'localStorage', {
  value: mockStorage,
  configurable: true,
});

describe('safeStorage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStorage.clear();
  });

  describe('get', () => {
    it('should return parsed JSON from localStorage', () => {
      mockStorage.setItem('test_key', JSON.stringify({ name: 'hello' }));
      expect(safeStorage.get('test_key')).toEqual({ name: 'hello' });
    });

    it('should return fallback when key does not exist', () => {
      expect(safeStorage.get('nonexistent', 'default')).toBe('default');
    });

    it('should return null when key does not exist and no fallback', () => {
      expect(safeStorage.get('nonexistent')).toBeNull();
    });

    it('should return fallback on invalid JSON', () => {
      mockStorage.setItem('bad_json', '{invalid');
      expect(safeStorage.get('bad_json', 'fallback')).toBe('fallback');
    });

    it('should return fallback when localStorage.getItem throws', () => {
      mockStorage.getItem.mockImplementationOnce(() => { throw new Error('Access denied'); });
      expect(safeStorage.get('any_key', 'fallback')).toBe('fallback');
    });
  });

  describe('getString', () => {
    it('should return raw string from localStorage', () => {
      mockStorage.setItem('raw_key', 'raw_value');
      expect(safeStorage.getString('raw_key')).toBe('raw_value');
    });

    it('should return fallback when key does not exist', () => {
      expect(safeStorage.getString('nonexistent', 'default')).toBe('default');
    });

    it('should return fallback when localStorage.getItem throws', () => {
      mockStorage.getItem.mockImplementationOnce(() => { throw new Error('Access denied'); });
      expect(safeStorage.getString('raw_key', 'default')).toBe('default');
    });
  });

  describe('set', () => {
    it('should store JSON-stringified value', () => {
      const result = safeStorage.set('test_key', { name: 'hello' });
      expect(result).toBe(true);
      expect(mockStorage.getItem('test_key')).toBe('{"name":"hello"}');
    });

    it('should return false when localStorage.setItem throws', () => {
      mockStorage.setItem.mockImplementationOnce(() => { throw new Error('Quota exceeded'); });
      const result = safeStorage.set('test_key', { name: 'hello' });
      expect(result).toBe(false);
    });
  });

  describe('setString', () => {
    it('should store raw string', () => {
      const result = safeStorage.setString('raw_key', 'raw_value');
      expect(result).toBe(true);
      expect(mockStorage.getItem('raw_key')).toBe('raw_value');
    });

    it('should return false when localStorage.setItem throws', () => {
      mockStorage.setItem.mockImplementationOnce(() => { throw new Error('Quota exceeded'); });
      const result = safeStorage.setString('raw_key', 'raw_value');
      expect(result).toBe(false);
    });
  });

  describe('remove', () => {
    it('should remove item from localStorage', () => {
      mockStorage.setItem('to_remove', 'value');
      safeStorage.remove('to_remove');
      expect(mockStorage.getItem('to_remove')).toBeNull();
    });

    it('should ignore errors when localStorage.removeItem throws', () => {
      mockStorage.removeItem.mockImplementationOnce(() => { throw new Error('Access denied'); });
      expect(() => safeStorage.remove('to_remove')).not.toThrow();
    });
  });
});
