import { useState, useEffect } from 'react';

/**
 * Debounce a value by the specified delay (ms).
 * Returns the latest value only after `delay` ms of inactivity.
 * Useful for rate-limiting search queries or auto-save triggers.
 */
export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}
