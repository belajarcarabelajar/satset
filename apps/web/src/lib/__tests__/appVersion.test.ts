import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAllCachesAndReload } from '../appVersion';

describe('clearAllCachesAndReload', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    // @ts-expect-error mocking window.location
    delete window.location;
    // @ts-expect-error mocking window.location
    window.location = { reload: vi.fn() };
    localStorage.setItem('satset-session', '{"token":"t"}');
    localStorage.setItem('satset-theme', 'dark');
    localStorage.setItem('sb-legacy-auth-token', '{"old":true}');
    localStorage.setItem('unrelated', '1');
    sessionStorage.setItem('draft', 'x');
  });

  afterEach(() => {
    window.location = originalLocation;
    localStorage.clear();
  });

  it('keeps satset-session and other satset- keys', async () => {
    await clearAllCachesAndReload();
    expect(localStorage.getItem('satset-session')).toBe('{"token":"t"}');
    expect(localStorage.getItem('satset-theme')).toBe('dark');
    expect(localStorage.getItem('unrelated')).toBeNull();
    expect(sessionStorage.getItem('draft')).toBeNull();
    expect(window.location.reload).toHaveBeenCalled();
  });

  it('drops legacy sb- keys', async () => {
    await clearAllCachesAndReload();
    expect(localStorage.getItem('sb-legacy-auth-token')).toBeNull();
  });
});
