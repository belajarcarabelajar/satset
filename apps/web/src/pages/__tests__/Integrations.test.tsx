import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Integrations from '../Integrations';
import { MemoryRouter } from 'react-router';
import * as authHook from '@/hooks/useSupabaseAuth';
import * as subscriptionHook from '@/hooks/useSubscription';
import * as telegramHook from '@/hooks/useTelegramIntegration';
import * as apiKeysHook from '@/hooks/useApiKeys';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for heavy VPS loads
vi.setConfig({ testTimeout: 60000 });

// Mock the react hooks
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: vi.fn(),
}));

vi.mock('@/hooks/useTelegramIntegration', () => ({
  useTelegramIntegration: vi.fn(),
}));

vi.mock('@/hooks/useApiKeys', () => ({
  useApiKeys: vi.fn(),
}));

// Mock sonner toast
const mockSonnerSuccess = vi.fn();
const mockSonnerError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (msg: string) => mockSonnerSuccess(msg),
    error: (msg: string) => mockSonnerError(msg),
  },
}));

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock Supabase client
const mockFunctionsInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockFunctionsInvoke(...args),
    },
  },
}));

// Setup JSDOM/Radix mocks
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();

// Mock Clipboard
const mockClipboardWriteText = vi.fn();
Object.defineProperty(navigator, 'clipboard', {
  value: {
    writeText: mockClipboardWriteText,
  },
  writable: true,
});

describe('Integrations Page - Comprehensive Test Suite', () => {
  const defaultUser = { id: 'user-123', email: 'test@satset.com' };

  // Mock implementation defaults
  const defaultAuthValue = { user: defaultUser, isLoading: false };
  const defaultSubscriptionValue = { isPro: true, isTeam: false, isLoading: false };
  
  const mockStartPairing = vi.fn();
  const mockCheckPairingStatus = vi.fn();
  const mockDisconnectTelegram = vi.fn();
  const mockTelegramRefetch = vi.fn();
  const defaultTelegramValue = {
    integration: null,
    isConnected: false,
    pairingCode: null,
    loading: false,
    pairing: false,
    startPairing: mockStartPairing,
    checkPairingStatus: mockCheckPairingStatus,
    disconnect: mockDisconnectTelegram,
    refetch: mockTelegramRefetch,
  };

  const mockGenerateApiKey = vi.fn();
  const mockRevokeApiKey = vi.fn();
  const mockDeleteApiKey = vi.fn();
  const mockApiKeysRefetch = vi.fn();
  const defaultApiKeysValue = {
    apiKeys: [],
    activeKeys: [],
    revokedKeys: [],
    expiredKeys: [],
    loading: false,
    generating: false,
    generateApiKey: mockGenerateApiKey,
    revokeApiKey: mockRevokeApiKey,
    deleteApiKey: mockDeleteApiKey,
    isExpired: (dateStr: string | null) => {
      if (!dateStr) return false;
      return new Date(dateStr).getTime() < new Date().getTime();
    },
    refetch: mockApiKeysRefetch,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Default hook behaviors
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue(defaultAuthValue as unknown as ReturnType<typeof authHook.useSupabaseAuth>);
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue(defaultSubscriptionValue as unknown as ReturnType<typeof subscriptionHook.useSubscription>);
    vi.mocked(telegramHook.useTelegramIntegration).mockReturnValue(defaultTelegramValue as unknown as ReturnType<typeof telegramHook.useTelegramIntegration>);
    vi.mocked(apiKeysHook.useApiKeys).mockReturnValue(defaultApiKeysValue as unknown as ReturnType<typeof apiKeysHook.useApiKeys>);
    
    // Default Supabase edge function checks (non-admin)
    mockFunctionsInvoke.mockResolvedValue({ data: { success: true, is_admin: false }, error: null });
  });
 
  afterEach(() => {
    vi.useRealTimers();
  });

  const renderComponent = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <Integrations />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  const waitForLoadingToSettle = async (isAdminUser = false) => {
    if (isAdminUser) {
      await waitFor(() => {
        expect(screen.getByText('Webhook Aktif (Admin)')).toBeInTheDocument();
      }, { timeout: 4000 });
    } else {
      await waitFor(() => {
        expect(screen.queryByText('Memeriksa hak akses...')).not.toBeInTheDocument();
      }, { timeout: 4000 });
    }
  };

  // 1. Test unauthenticated redirect
  it('should redirect unauthenticated users back to /auth', () => {
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: null,
      isLoading: false,
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);

    renderComponent();
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  // 2. Test access-gating for unsubscribed (free) users
  it('should render locked paywall if user is not Pro or Team subscriber', () => {
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue({
      isPro: false,
      isTeam: false,
      isLoading: false,
    } as unknown as ReturnType<typeof subscriptionHook.useSubscription>);

    renderComponent();

    // Verify upgrade cards and lock screen
    expect(screen.getByText('Fitur Khusus Pro & Team')).toBeInTheDocument();
    expect(screen.getByText(/Integrasi eksternal \(Obsidian Sync & API Keys\) hanya tersedia/)).toBeInTheDocument();
    
    // Verify features list
    expect(screen.getByText('Sinkronisasi catatan ke Obsidian')).toBeInTheDocument();
    expect(screen.getByText('Generate & kelola API Keys')).toBeInTheDocument();
    expect(screen.getByText('Integrasi Telegram Bot')).toBeInTheDocument();

    // Verify upgrade navigation
    const upgradeButton = screen.getByRole('button', { name: /Upgrade ke Pro/i });
    fireEvent.click(upgradeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/pricing');
  });

  // 3. Test unlocked workspace for Pro/Team users
  it('should render all three integration cards if user has Pro/Team status', async () => {
    renderComponent();
    await waitForLoadingToSettle();

    expect(screen.queryByText('Fitur Khusus Pro & Team')).not.toBeInTheDocument();
    expect(screen.getByText('Obsidian Sync')).toBeInTheDocument();
    expect(screen.getByText('Telegram Integration')).toBeInTheDocument();
    expect(screen.getByText('API Keys')).toBeInTheDocument();

    // Back to app button
    const backButton = screen.getAllByRole('button').find(el => el.querySelector('.lucide-arrow-left'));
    expect(backButton).toBeInTheDocument();
    if (backButton) {
      fireEvent.click(backButton);
      expect(mockNavigate).toHaveBeenCalledWith('/app');
    }
  });

  // 4. Test Obsidian Sync card instructions
  it('should render Obsidian Sync card details and verification instructions link', async () => {
    renderComponent();
    await waitForLoadingToSettle();

    expect(screen.getByText('Obsidian Sync')).toBeInTheDocument();
    expect(screen.getByText(/Sinkronkan catatan Satset Anda dengan vault Obsidian lokal/)).toBeInTheDocument();
    expect(screen.getByText('Cara kerja:')).toBeInTheDocument();
    expect(screen.getByText('Generate API key di bawah')).toBeInTheDocument();
    
    const docLink = screen.getByText('Panduan Instalasi & Dokumentasi');
    expect(docLink.closest('a')).toHaveAttribute('href', '/app/obsidian-sync');
  });

  // 5. Test Telegram Bot Pairing guide and poll lifecycle (disconnected)
  it('should support starting Telegram pairing process and poll for status', async () => {
    mockStartPairing.mockResolvedValue('XYZ987');
    mockCheckPairingStatus.mockResolvedValue(true);

    renderComponent();
    await waitForLoadingToSettle();

    // Pairing guide checklist
    expect(screen.getByText('Telegram Integration')).toBeInTheDocument();
    expect(screen.getByText('Cara Menghubungkan:')).toBeInTheDocument();
    expect(screen.getByText('@SatsetSyncBot')).toBeInTheDocument();

    // Now activate fake timers
    vi.useFakeTimers();

    // Click Pairing button
    const pairingButton = screen.getByRole('button', { name: /Generate Kode Pairing/i });
    
    // Trigger action which schedules async startPairing
    await fireEvent.click(pairingButton);
    
    // Code is displayed
    await vi.waitFor(() => {
      expect(screen.getByText('XYZ987')).toBeInTheDocument();
    });

    // Simulate interval ticking by 3000ms
    await vi.advanceTimersByTimeAsync(3000);
    expect(mockCheckPairingStatus).toHaveBeenCalled();
    expect(mockSonnerSuccess).toHaveBeenCalledWith('Telegram berhasil terhubung!');
  });

  it('should display previous pairing code or revoke option if present', async () => {
    vi.mocked(telegramHook.useTelegramIntegration).mockReturnValue({
      ...defaultTelegramValue,
      pairingCode: 'OLD123',
    } as unknown as ReturnType<typeof telegramHook.useTelegramIntegration>);

    renderComponent();
    await waitForLoadingToSettle();

    const showOldCodeBtn = screen.getByRole('button', { name: /Tampilkan Kode Lama/i });
    const revokeBtn = screen.getByRole('button', { name: /Revoke/i });
    
    expect(showOldCodeBtn).toBeInTheDocument();
    expect(revokeBtn).toBeInTheDocument();

    // Revoke old code calls disconnect
    fireEvent.click(revokeBtn);
    expect(mockDisconnectTelegram).toHaveBeenCalled();

    // Clicking Tampilkan Kode Lama sets polling
    fireEvent.click(showOldCodeBtn);
    
    // Code is displayed in the DOM
    await waitFor(() => {
      expect(screen.getByText('OLD123')).toBeInTheDocument();
    });
  });

  // 6. Test Telegram Bot Connected state, instructions, and disconnect lifecycle
  it('should render connected state for Telegram and support disconnecting', async () => {
    vi.mocked(telegramHook.useTelegramIntegration).mockReturnValue({
      ...defaultTelegramValue,
      isConnected: true,
    } as unknown as ReturnType<typeof telegramHook.useTelegramIntegration>);

    renderComponent();
    await waitForLoadingToSettle();

    // Success banner indicators
    expect(screen.getByText('Terhubung')).toBeInTheDocument();
    expect(screen.getByText(/Telegram Anda sudah terhubung. Kirim pesan teks ke bot/)).toBeInTheDocument();

    // Trigger disconnect trigger Dialog
    const disconnectBtn = screen.getByRole('button', { name: /Putuskan Telegram/i });
    fireEvent.click(disconnectBtn);

    // Dialog pops up
    expect(screen.getByText('Putuskan Telegram?')).toBeInTheDocument();
    expect(screen.getByText(/Bot Telegram tidak akan bisa lagi mengirim catatan/)).toBeInTheDocument();

    // Click confirm button
    const confirmBtn = screen.getByRole('button', { name: 'Putuskan' });
    fireEvent.click(confirmBtn);

    expect(mockDisconnectTelegram).toHaveBeenCalled();
  });

  // 7. Test Telegram bot Admin webhook actions
  it('should render admin section and webhook settings if user is admin', async () => {
    mockFunctionsInvoke.mockResolvedValueOnce({
      data: { success: true, is_admin: true },
      error: null
    });
    // For verification check
    mockFunctionsInvoke.mockResolvedValueOnce({
      data: { success: true, webhook: { url: 'https://webhook.url' } },
      error: null
    });

    renderComponent();
    await waitForLoadingToSettle(true);

    // Admin headers
    expect(screen.getByText('Webhook Aktif (Admin)')).toBeInTheDocument();
    expect(screen.getByText('Bot Telegram sudah siap menerima pesan')).toBeInTheDocument();

    // Clicking setting options to force re-setup webhook
    const settingsBtn = screen.getByTitle('Force Re-setup Webhook');
    expect(settingsBtn).toBeInTheDocument();

    mockFunctionsInvoke.mockResolvedValueOnce({
      data: { success: true },
      error: null
    });

    fireEvent.click(settingsBtn);

    await waitFor(() => {
      expect(mockSonnerSuccess).toHaveBeenCalledWith('Webhook berhasil disetup!');
    });
  });

  // 8. Test API key generation flow, name field, limits, copy/dismiss
  it('should handle API key generation, copying to clipboard, and active limits successfully', async () => {
    mockGenerateApiKey.mockResolvedValue('satset_token_abcdef123456');

    renderComponent();
    await waitForLoadingToSettle();

    const inputName = screen.getByLabelText('Key Name');
    fireEvent.change(inputName, { target: { value: 'Obsidian Home Sync' } });
    expect(inputName).toHaveValue('Obsidian Home Sync');

    const generateBtn = screen.getByRole('button', { name: 'Generate Key' });
    fireEvent.click(generateBtn);

    expect(mockGenerateApiKey).toHaveBeenCalledWith('Obsidian Home Sync');

    // Displays newly generated key
    await waitFor(() => {
      expect(screen.getByText(/🔑 API key baru Anda/)).toBeInTheDocument();
      expect(screen.getByText('satset_token_abcdef123456')).toBeInTheDocument();
    });

    // Copy to clipboard mock
    const copyBtn = screen.getAllByRole('button').find(el => 
      el.querySelector('.lucide-copy') || 
      el.querySelector('svg')?.classList.contains('lucide-copy')
    );
    expect(copyBtn).toBeInTheDocument();
    if (copyBtn) {
      fireEvent.click(copyBtn);
      expect(mockClipboardWriteText).toHaveBeenCalledWith('satset_token_abcdef123456');
      await waitFor(() => {
        expect(mockSonnerSuccess).toHaveBeenCalledWith('Token copied to clipboard');
      });
    }

    // Dismiss generated key info
    const dismissBtn = screen.getByRole('button', { name: 'Dismiss' });
    fireEvent.click(dismissBtn);
    expect(screen.queryByText(/🔑 API key baru Anda/)).not.toBeInTheDocument();
  });

  it('should disable generator button and show warning if 3 active keys exist', async () => {
    vi.mocked(apiKeysHook.useApiKeys).mockReturnValue({
      ...defaultApiKeysValue,
      activeKeys: [
        { id: '1', name: 'Key 1', token: 'satset_t***key1', created_at: '2026-01-01', expires_at: '2026-04-01', revoked: false, last_used_at: null },
        { id: '2', name: 'Key 2', token: 'satset_t***key2', created_at: '2026-01-01', expires_at: '2026-04-01', revoked: false, last_used_at: null },
        { id: '3', name: 'Key 3', token: 'satset_t***key3', created_at: '2026-01-01', expires_at: '2026-04-01', revoked: false, last_used_at: null },
      ],
    } as unknown as ReturnType<typeof apiKeysHook.useApiKeys>);

    renderComponent();
    await waitForLoadingToSettle();

    const generateBtn = screen.getByRole('button', { name: 'Generate Key' });
    expect(generateBtn).toBeDisabled();
    expect(screen.getByText('Maksimal 3 API key aktif diizinkan. Revoke key yang ada untuk membuat yang baru.')).toBeInTheDocument();
  });

  // 9. Test API Keys active list rendering, expiry warnings, and revoke flow
  it('should display active keys list and handle revoking a key', async () => {
    // 6 days left (warning state)
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 6);

    vi.mocked(apiKeysHook.useApiKeys).mockReturnValue({
      ...defaultApiKeysValue,
      activeKeys: [
        {
          id: 'key-active-id',
          name: 'My Obsidian Sync Key',
          token: 'satset_tok***4567',
          created_at: '2026-05-01T00:00:00Z',
          expires_at: expiryDate.toISOString(),
          revoked: false,
          last_used_at: '2026-05-15T00:00:00Z'
        }
      ]
    } as unknown as ReturnType<typeof apiKeysHook.useApiKeys>);

    renderComponent();
    await waitForLoadingToSettle();

    // Check display items
    expect(screen.getByText('Active Keys')).toBeInTheDocument();
    expect(screen.getByText('My Obsidian Sync Key')).toBeInTheDocument();
    expect(screen.getByText('satset_tok***4567')).toBeInTheDocument();
    expect(screen.getByText('6 hari lagi')).toBeInTheDocument();
    expect(screen.getByText(/⚠️ Key ini akan kedaluwarsa dalam 6 hari/)).toBeInTheDocument();

    // Revoke flow
    const revokeIconBtn = screen.getAllByRole('button').find(el => 
      el.querySelector('.lucide-ban') || 
      el.querySelector('svg')?.classList.contains('lucide-ban')
    );
    expect(revokeIconBtn).toBeInTheDocument();
    if (revokeIconBtn) {
      fireEvent.click(revokeIconBtn);
    }

    // Confirm dialog
    expect(screen.getByText('Revoke API Key')).toBeInTheDocument();
    expect(screen.getByText(/Ini akan langsung menonaktifkan API key ini/)).toBeInTheDocument();

    const confirmRevokeBtn = screen.getByRole('button', { name: 'Revoke' });
    fireEvent.click(confirmRevokeBtn);

    expect(mockRevokeApiKey).toHaveBeenCalledWith('key-active-id');
  });

  // 10. Test API Keys expired list rendering, regeneration, and deletion flow
  it('should render expired keys and handle regeneration and deletion', async () => {
    mockGenerateApiKey.mockResolvedValue('satset_regenerated_token');

    vi.mocked(apiKeysHook.useApiKeys).mockReturnValue({
      ...defaultApiKeysValue,
      expiredKeys: [
        {
          id: 'key-expired-id',
          name: 'Old Obsidian Sync',
          token: 'satset_tok***old',
          created_at: '2026-01-01T00:00:00Z',
          expires_at: '2026-04-01T00:00:00Z',
          revoked: false,
          last_used_at: null
        }
      ]
    } as unknown as ReturnType<typeof apiKeysHook.useApiKeys>);

    renderComponent();
    await waitForLoadingToSettle();

    expect(screen.getByText('Key Kedaluwarsa')).toBeInTheDocument();
    expect(screen.getByText('Old Obsidian Sync')).toBeInTheDocument();
    expect(screen.getByText('satset_tok***old')).toBeInTheDocument();

    // Test Regenerate Flow
    const regenerateBtn = screen.getByRole('button', { name: 'Regenerate' });
    fireEvent.click(regenerateBtn);

    expect(screen.getByText('Regenerate API Key?')).toBeInTheDocument();
    const confirmRegenBtn = screen.getByRole('button', { name: 'Regenerate' });
    fireEvent.click(confirmRegenBtn);

    expect(mockRevokeApiKey).toHaveBeenCalledWith('key-expired-id');
    await waitFor(() => {
      expect(mockGenerateApiKey).toHaveBeenCalledWith('Old Obsidian Sync');
      expect(mockSonnerSuccess).toHaveBeenCalledWith('API key berhasil di-regenerate!');
    });

    // Test Delete Flow
    const deleteBtn = screen.getAllByRole('button').find(el => 
      el.className.includes('text-red-500') || 
      el.className.includes('text-red-600') ||
      el.querySelector('.lucide-trash-2') ||
      el.querySelector('svg')?.classList.contains('lucide-trash-2')
    );
    expect(deleteBtn).toBeInTheDocument();
    if (deleteBtn) {
      fireEvent.click(deleteBtn);
    }

    expect(screen.getByText('Hapus API Key?')).toBeInTheDocument();
    const confirmDeleteBtn = screen.getByRole('button', { name: 'Hapus' });
    fireEvent.click(confirmDeleteBtn);

    expect(mockDeleteApiKey).toHaveBeenCalledWith('key-expired-id');
  });

  // 11. Test API Keys revoked list rendering and deletion flow
  it('should render revoked keys and handle deletion', async () => {
    vi.mocked(apiKeysHook.useApiKeys).mockReturnValue({
      ...defaultApiKeysValue,
      revokedKeys: [
        {
          id: 'key-revoked-id',
          name: 'Revoked Obsidian Sync',
          token: 'satset_token_to_mask',
          created_at: '2026-05-01T00:00:00Z',
          expires_at: '2026-08-01T00:00:00Z',
          revoked: true,
          last_used_at: null
        }
      ]
    } as unknown as ReturnType<typeof apiKeysHook.useApiKeys>);

    renderComponent();
    await waitForLoadingToSettle();

    expect(screen.getByText('Revoked Keys')).toBeInTheDocument();
    expect(screen.getByText('Revoked Obsidian Sync')).toBeInTheDocument();
    // Tokens are masked: satset_tok••••••••mask
    expect(screen.getByText('satset_tok••••••••mask')).toBeInTheDocument();

    const deleteBtn = screen.getAllByRole('button').find(el => 
      el.className.includes('text-red-500') || 
      el.className.includes('text-red-600') ||
      el.querySelector('.lucide-trash-2') ||
      el.querySelector('svg')?.classList.contains('lucide-trash-2')
    );
    expect(deleteBtn).toBeInTheDocument();
    if (deleteBtn) {
      fireEvent.click(deleteBtn);
    }

    expect(screen.getByText('Delete API Key')).toBeInTheDocument();
    const confirmDeleteBtn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmDeleteBtn);

    expect(mockDeleteApiKey).toHaveBeenCalledWith('key-revoked-id');
  });

  // 12. Test Helmet SEO elements configuration
  it('should configure Helmet SEO and tag structures correctly', async () => {
    renderComponent();
    await waitForLoadingToSettle();

    // Check SEO metadata injection. Helmet can write the title before the other
    // head tags, so every tag is awaited, not only the title (flaky on main).
    await waitFor(() => {
      expect(document.title).toBe('Integrations - Satset Note-taking');
      expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://satset.belajarcarabelajar.com/integrations');
      expect(document.querySelector('meta[name="description"]')).toHaveAttribute(
        'content',
        'Manage external integrations for Satset Note-taking. Connect with Obsidian and other tools.',
      );
      expect(document.querySelector('meta[property="og:title"]')).toHaveAttribute('content', 'Integrations - Satset Note-taking');
      expect(document.querySelector('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary_large_image');
    });
  });
}, 15000);
