/**
 * @vitest-environment jsdom
 */
// Drives the real client shim against a mocked fetch, so the parser is tested on the
// error shape production returns, not on a hand-made one.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { supabase } from '@/integrations/supabase/client';
import { functionErrorCode } from '../errorUtils';

describe('functionErrorCode on the real shim error', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads reauth_required from a 403 delete-account answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify({ error: 'Masukkan password Anda lagi', code: 'reauth_required' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const { error } = await supabase.functions.invoke('delete-account', { body: {} });

    expect(functionErrorCode(error)).toBe('reauth_required');
  });

  it('returns null for an error without a JSON message', () => {
    expect(functionErrorCode({ message: 'Function invocation failed' })).toBeNull();
    expect(functionErrorCode(null)).toBeNull();
  });
});
