/**
 * Safe localStorage wrapper with JSON serialization and error handling.
 * Handles quota exceeded, private browsing, and unavailable storage errors.
 */
export const safeStorage = {
  /**
   * Get a value from localStorage, parsing JSON if needed.
   * Returns the fallback (or null) on any error.
   */
  get<T>(key: string, fallback: T | null = null): T | null {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },

  /**
   * Get a raw string value from localStorage (no JSON parsing).
   */
  getString(key: string, fallback: string | null = null): string | null {
    try {
      return localStorage.getItem(key) ?? fallback;
    } catch {
      return fallback;
    }
  },

  /**
   * Set a value in localStorage, JSON-stringifying it.
   * Returns true on success, false on failure (e.g. quota exceeded).
   */
  set<T>(key: string, value: T): boolean {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Set a raw string value in localStorage (no JSON stringification).
   */
  setString(key: string, value: string): boolean {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Remove a key from localStorage.
   */
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore errors
    }
  },
};
