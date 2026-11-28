import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetIntegration = vi.fn();
const mockRequestPairingCode = vi.fn();

vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({ user: { id: 'user-1' } }),
}));

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('@/api/telegramApi', () => ({
  telegramApi: {
    getTelegramIntegration: (...args: unknown[]) => mockGetIntegration(...args),
    requestPairingCode: (...args: unknown[]) => mockRequestPairingCode(...args),
  },
}));

import { useTelegramIntegration } from '../useTelegramIntegration';

const row = (overrides: Record<string, unknown>) => ({
  id: 'row-new',
  user_id: 'user-1',
  chat_id: null,
  pairing_code: 'SRV234',
  paired: false,
  bot_token_hint: null,
  created_at: '2026-11-10T00:00:00.000Z',
  ...overrides,
});

describe('useTelegramIntegration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns the pairing code the server created, not one made on the device', async () => {
    mockGetIntegration.mockResolvedValue({ data: null, error: null });
    mockRequestPairingCode.mockResolvedValue({ data: { pairing_code: 'SRV234' }, error: null });
    const { result } = renderHook(() => useTelegramIntegration());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let code: string | null = null;
    await act(async () => {
      code = await result.current.startPairing();
    });

    expect(code).toBe('SRV234');
    expect(mockRequestPairingCode).toHaveBeenCalledTimes(1);
  });

  it("polls the caller's latest row by user, so a code made after the hook loaded is seen as paired", async () => {
    // Loaded before any code existed; the server then inserted a new row and the bot paired it.
    mockGetIntegration.mockResolvedValueOnce({ data: null, error: null });
    const { result } = renderHook(() => useTelegramIntegration());
    await waitFor(() => expect(result.current.loading).toBe(false));
    mockGetIntegration.mockResolvedValue({ data: row({ paired: true, chat_id: 42, pairing_code: null }), error: null });

    let paired = false;
    await act(async () => {
      paired = await result.current.checkPairingStatus();
    });

    expect(paired).toBe(true);
    expect(mockGetIntegration).toHaveBeenLastCalledWith('user-1');
    await waitFor(() => expect(result.current.isConnected).toBe(true));
  });
});
