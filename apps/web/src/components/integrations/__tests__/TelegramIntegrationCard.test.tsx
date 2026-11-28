import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TelegramIntegrationCard } from '../TelegramIntegrationCard';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockStartPairing = vi.fn();
const mockCheckPairingStatus = vi.fn();
const mockDisconnect = vi.fn();
const mockUseTelegramIntegration = vi.fn();
const mockSetPhotoOcrConsent = vi.fn();

vi.mock('@/api/telegramApi', () => ({
  telegramApi: {
    setPhotoOcrConsent: (...args: unknown[]) => mockSetPhotoOcrConsent(...args),
  },
}));

vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({
    user: { id: 'test-user-id' },
  }),
}));

vi.mock('@/hooks/useTelegramIntegration', () => ({
  useTelegramIntegration: () => mockUseTelegramIntegration(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: vi.fn(),
    },
  },
}));

import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

describe('TelegramIntegrationCard Component Tests', () => {
  const defaultIntegrationMock = {
    isConnected: false,
    pairingCode: null,
    loading: false,
    pairing: false,
    startPairing: mockStartPairing,
    checkPairingStatus: mockCheckPairingStatus,
    disconnect: mockDisconnect,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockStartPairing.mockReset();
    mockCheckPairingStatus.mockReset();
    mockUseTelegramIntegration.mockReturnValue(defaultIntegrationMock);
    // Default mock implementation for admin check (not admin by default)
    vi.mocked(supabase.functions.invoke).mockResolvedValue({
      data: { success: true, is_admin: false },
      error: null,
    } as never);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders loading state when telegramLoading is true', () => {
    mockUseTelegramIntegration.mockReturnValue({
      ...defaultIntegrationMock,
      loading: true,
    });

    render(<TelegramIntegrationCard />);
    expect(screen.getByText('Memuat status...')).toBeInTheDocument();
  });

  it('renders connected state correctly and triggers disconnect action', async () => {
    mockUseTelegramIntegration.mockReturnValue({
      ...defaultIntegrationMock,
      isConnected: true,
    });

    render(<TelegramIntegrationCard />);

    expect(screen.getByText('Terhubung')).toBeInTheDocument();
    expect(screen.getByText(/Telegram Anda sudah terhubung/i)).toBeInTheDocument();

    // Trigger disconnect confirmation alert dialog
    const disconnectTrigger = screen.getByRole('button', { name: /Putuskan Telegram/i });
    fireEvent.click(disconnectTrigger);

    expect(screen.getByText('Putuskan Telegram?')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'Putuskan' });
    fireEvent.click(confirmBtn);

    expect(mockDisconnect).toHaveBeenCalledTimes(1);
  });

  it('shows the Telegram photo OCR consent off by default and saves it for the account when checked', async () => {
    mockSetPhotoOcrConsent.mockResolvedValue({ error: null });
    mockUseTelegramIntegration.mockReturnValue({
      ...defaultIntegrationMock,
      isConnected: true,
      integration: { id: 'int-1', photo_ocr_consent: 0 },
    });

    render(<TelegramIntegrationCard />);

    const toggle = screen.getByRole('checkbox', { name: /OCR foto Telegram/i });
    expect(toggle).not.toBeChecked();
    expect(screen.getByText(/penyedia AI \(Anthropic\).*tidak menyimpan foto/i)).toBeInTheDocument();

    fireEvent.click(toggle);

    await waitFor(() => expect(mockSetPhotoOcrConsent).toHaveBeenCalledWith('int-1', true));
    expect(toggle).toBeChecked();
  });

  it('handles pairing flow: generation and polling', async () => {
    vi.useFakeTimers();
    mockStartPairing.mockResolvedValue('XYZ123');
    mockCheckPairingStatus.mockResolvedValue(false);

    render(<TelegramIntegrationCard />);

    const generateBtn = screen.getByRole('button', { name: /Generate Kode Pairing/i });
    fireEvent.click(generateBtn);

    expect(mockStartPairing).toHaveBeenCalledTimes(1);

    // Resolve startPairing promise
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('XYZ123')).toBeInTheDocument();

    // Verify polling triggers checkPairingStatus
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(mockCheckPairingStatus).toHaveBeenCalledTimes(1);

    // Mock successful pairing on next tick
    mockCheckPairingStatus.mockResolvedValue(true);
    // Simulate useTelegramIntegration returning isConnected=true to stop polling
    mockUseTelegramIntegration.mockReturnValue({
      ...defaultIntegrationMock,
      isConnected: true,
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(mockCheckPairingStatus).toHaveBeenCalledTimes(2);

    expect(toast.success).toHaveBeenCalledWith('Telegram berhasil terhubung!');
  });

  it('stops polling the pairing status after 10 minutes and hides the expired code', async () => {
    vi.useFakeTimers();
    mockStartPairing.mockResolvedValue('XYZ123');
    mockCheckPairingStatus.mockResolvedValue(false);

    render(<TelegramIntegrationCard />);

    fireEvent.click(screen.getByRole('button', { name: /Generate Kode Pairing/i }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.getByText('XYZ123')).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000 + 3000);
    });
    const callsAtDeadline = mockCheckPairingStatus.mock.calls.length;
    expect(screen.queryByText('XYZ123')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
    });
    expect(mockCheckPairingStatus).toHaveBeenCalledTimes(callsAtDeadline);
  });

  it('renders admin-only sections when webhook is active', async () => {
    // Return admin status as true, and webhook as active
    vi.mocked(supabase.functions.invoke).mockImplementation(async (fnName, options) => {
      if (fnName === 'telegram-setup-webhook') {
        if (options?.body?.action === 'check_admin') {
          return { data: { success: true, is_admin: true }, error: null } as never;
        }
        if (options?.body?.action === 'verify') {
          return { data: { success: true, webhook: { url: 'https://example.com' } }, error: null } as never;
        }
      }
      return { data: null, error: new Error('Not implemented') } as never;
    });

    render(<TelegramIntegrationCard />);

    // Wait for admin check to complete and status checking
    await waitFor(() => {
      expect(screen.getByText('Webhook Aktif (Admin)')).toBeInTheDocument();
    });
  });

  it('supports webhook setup when webhook is inactive', async () => {
    // Return admin status as true, webhook as inactive initially, then setup succeeds
    vi.mocked(supabase.functions.invoke).mockImplementation(async (fnName, options) => {
      if (fnName === 'telegram-setup-webhook') {
        if (options?.body?.action === 'check_admin') {
          return { data: { success: true, is_admin: true }, error: null } as never;
        }
        if (options?.body?.action === 'verify') {
          return { data: { success: false }, error: null } as never;
        }
        if (options?.body?.action === 'setup') {
          return { data: { success: true }, error: null } as never;
        }
      }
      return { data: null, error: new Error('Not implemented') } as never;
    });

    render(<TelegramIntegrationCard />);

    await waitFor(() => {
      expect(screen.getByText('Webhook Belum Disetup (Admin)')).toBeInTheDocument();
    });

    const setupBtn = screen.getByRole('button', { name: /Setup Webhook/i });
    fireEvent.click(setupBtn);

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Webhook berhasil disetup!');
    });
  });
});
