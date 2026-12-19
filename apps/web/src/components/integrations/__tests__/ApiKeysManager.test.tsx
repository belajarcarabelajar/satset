import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiKeysManager } from '../ApiKeysManager';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockGenerateApiKey = vi.fn();
const mockRevokeApiKey = vi.fn();
const mockDeleteApiKey = vi.fn();

vi.mock('@/hooks/useApiKeys', () => ({
  useApiKeys: vi.fn(),
}));

// The api module under the real hook, for tests that follow a click down to the stored row.
const apiMock = vi.hoisted(() => ({
  user: { id: 'user_1' },
  fetchApiKeys: vi.fn(),
  insertApiKey: vi.fn(),
  revokeApiKey: vi.fn(),
  deleteApiKey: vi.fn(),
}));

vi.mock('@/api/apiKeysApi', () => ({
  apiKeysApi: {
    fetchApiKeys: apiMock.fetchApiKeys,
    insertApiKey: apiMock.insertApiKey,
    revokeApiKey: apiMock.revokeApiKey,
    deleteApiKey: apiMock.deleteApiKey,
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: apiMock.user }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

import { useApiKeys } from '@/hooks/useApiKeys';
import { toast } from 'sonner';

describe('ApiKeysManager Component Tests', () => {
  const originalClipboard = navigator.clipboard;
  const mockWriteText = vi.fn();

  beforeAll(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: mockWriteText,
      },
      writable: true,
    });
  });

  afterAll(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  const setupMock = (overrides = {}) => {
    vi.mocked(useApiKeys).mockReturnValue({
      activeKeys: [],
      revokedKeys: [],
      expiredKeys: [],
      loading: false,
      generating: false,
      generateApiKey: mockGenerateApiKey,
      revokeApiKey: mockRevokeApiKey,
      deleteApiKey: mockDeleteApiKey,
      ...overrides,
    });
  };

  const useRealHook = async (rows: unknown[] = []) => {
    const actual = await vi.importActual<typeof import('@/hooks/useApiKeys')>('@/hooks/useApiKeys');
    vi.mocked(useApiKeys).mockImplementation(actual.useApiKeys);
    apiMock.fetchApiKeys.mockResolvedValue({ data: rows, error: null });
    apiMock.insertApiKey.mockResolvedValue({ error: null });
  };

  it('creates a read key named Obsidian (baca) with scope notes:read and warns that it reads every note', async () => {
    await useRealHook();

    render(<ApiKeysManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Buat Key Baca' }));

    await waitFor(() => {
      expect(apiMock.insertApiKey).toHaveBeenCalledWith(
        expect.objectContaining({ user_id: 'user_1', name: 'Obsidian (baca)', scope: 'notes:read' }),
      );
    });
    expect(await screen.findByText(/bisa membaca semua catatan Anda/)).toBeInTheDocument();
    expect(screen.getByText(/simpan seperti password/i)).toBeInTheDocument();
    expect(screen.getByText(/passphrase enkripsi/)).toBeInTheDocument();
  });

  it('stores a key from Generate Key with scope inbox and shows no read warning', async () => {
    await useRealHook();

    render(<ApiKeysManager />);
    fireEvent.click(screen.getByRole('button', { name: 'Generate Key' }));

    await waitFor(() => {
      expect(apiMock.insertApiKey).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Agen AI', scope: 'inbox' }),
      );
    });
    expect(await screen.findByText(/API key baru Anda/i)).toBeInTheDocument();
    expect(screen.queryByText(/bisa membaca semua catatan Anda/)).not.toBeInTheDocument();
  });

  it('labels each key with its scope, and a row without scope as an inbox key', () => {
    setupMock({
      activeKeys: [
        { id: 'k_in', name: 'Agen laptop', token: 'tok_in', created_at: '2026-05-01', expires_at: null, scope: 'inbox' },
        { id: 'k_rd', name: 'Sinkron vault', token: 'tok_rd', created_at: '2026-05-01', expires_at: null, scope: 'notes:read' },
        { id: 'k_old', name: 'Key lama', token: 'tok_old', created_at: '2026-05-01', expires_at: null },
      ],
      expiredKeys: [
        { id: 'k_exp', name: 'Sinkron lama', token: 'tok_exp', created_at: '2026-01-01', expires_at: '2026-04-01T00:00:00Z', scope: 'notes:read' },
      ],
    });

    render(<ApiKeysManager />);

    expect(screen.getAllByText('Tulis ke inbox')).toHaveLength(2);
    expect(screen.getAllByText('Baca catatan')).toHaveLength(2);
    expect(screen.getByText('Sinkron vault').parentElement!.textContent).toContain('Baca catatan');
    expect(screen.getByText('Key lama').parentElement!.textContent).toContain('Tulis ke inbox');
  });

  it('regenerates an expired read key as a read key and shows the read warning', async () => {
    setupMock({
      expiredKeys: [
        { id: 'k_exp', name: 'Obsidian (baca)', token: 'tok_exp', created_at: '2026-01-01', expires_at: '2026-04-01T00:00:00Z', scope: 'notes:read' },
      ],
    });
    mockGenerateApiKey.mockResolvedValue('satset_token_read_again');

    render(<ApiKeysManager />);
    fireEvent.click(screen.getByRole('button', { name: /Regenerate/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Regenerate' }));

    await waitFor(() => {
      expect(mockGenerateApiKey).toHaveBeenCalledWith('Obsidian (baca)', 'notes:read');
    });
    expect(await screen.findByText(/bisa membaca semua catatan Anda/)).toBeInTheDocument();
  });

  it('renders loading state correctly', () => {
    setupMock({ loading: true });

    render(<ApiKeysManager />);

    expect(screen.getByText('Loading API keys...')).toBeInTheDocument();
  });

  it('renders empty lists correctly', () => {
    setupMock();

    render(<ApiKeysManager />);

    expect(screen.queryByText('Active Keys')).not.toBeInTheDocument();
    expect(screen.queryByText('Revoked Keys')).not.toBeInTheDocument();
    expect(screen.queryByText('Key Kedaluwarsa')).not.toBeInTheDocument();
  });

  it('handles name changes and generate action', async () => {
    setupMock();
    mockGenerateApiKey.mockResolvedValue('satset_token_abcdef123456');

    render(<ApiKeysManager />);

    const nameInput = screen.getByLabelText('Key Name');
    fireEvent.change(nameInput, { target: { value: 'My Test Key' } });

    const generateBtn = screen.getByRole('button', { name: 'Generate Key' });
    fireEvent.click(generateBtn);

    expect(mockGenerateApiKey).toHaveBeenCalledWith('My Test Key');

    await waitFor(() => {
      expect(screen.getByText(/API key baru Anda/i)).toBeInTheDocument();
      expect(screen.getByText('satset_token_abcdef123456')).toBeInTheDocument();
    });

    // Copy to clipboard check
    const copyBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-copy'))!;
    fireEvent.click(copyBtn);
    expect(mockWriteText).toHaveBeenCalledWith('satset_token_abcdef123456');
    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith('Token copied to clipboard');
    });

    // Dismiss check
    const dismissBtn = screen.getByRole('button', { name: 'Dismiss' });
    fireEvent.click(dismissBtn);
    expect(screen.queryByText('satset_token_abcdef123456')).not.toBeInTheDocument();
  });

  it('names a new key Agen AI by default, since keys now serve the agent API', () => {
    setupMock();

    render(<ApiKeysManager />);

    const nameInput = screen.getByLabelText('Key Name');
    expect(nameInput).toHaveValue('Agen AI');
    expect(nameInput).toHaveAttribute('placeholder', 'mis. Agen AI di laptop');
  });

  it('falls back to the name Agen AI when the name field is left blank', () => {
    setupMock();
    mockGenerateApiKey.mockResolvedValue('satset_token_blank_name');

    render(<ApiKeysManager />);

    fireEvent.change(screen.getByLabelText('Key Name'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Generate Key' }));

    expect(mockGenerateApiKey).toHaveBeenCalledWith('Agen AI');
  });

  it('limits key creation when 3 active keys exist', () => {
    setupMock({
      activeKeys: [
        { id: '1', name: 'Key 1', token: 'token1...', created_at: '2026-05-01', expires_at: null },
        { id: '2', name: 'Key 2', token: 'token2...', created_at: '2026-05-01', expires_at: null },
        { id: '3', name: 'Key 3', token: 'token3...', created_at: '2026-05-01', expires_at: null },
      ],
    });

    render(<ApiKeysManager />);

    const generateBtn = screen.getByRole('button', { name: 'Generate Key' });
    expect(generateBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Buat Key Baca' })).toBeDisabled();
    expect(screen.getByText(/Maksimal 3 API key aktif diizinkan/i)).toBeInTheDocument();
  });

  it('renders active keys list with remaining days and revokes a key', async () => {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 6);
    
    setupMock({
      activeKeys: [
        {
          id: 'key_1',
          name: 'Agen AI laptop',
          token: 'satset_key_active',
          created_at: '2026-05-01T00:00:00Z',
          expires_at: expiresAt.toISOString(),
          last_used_at: '2026-05-20T00:00:00Z',
        },
      ],
    });

    render(<ApiKeysManager />);

    expect(screen.getByText('Agen AI laptop')).toBeInTheDocument();
    expect(screen.getByText('6 hari lagi')).toBeInTheDocument();

    const revokeBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-ban'))!;
    fireEvent.click(revokeBtn);

    expect(screen.getByText('Revoke API Key')).toBeInTheDocument();

    const confirmBtn = screen.getByRole('button', { name: 'Revoke' });
    fireEvent.click(confirmBtn);

    expect(mockRevokeApiKey).toHaveBeenCalledWith('key_1');
  });

  it('renders expired keys, and supports regeneration and deletion', async () => {
    setupMock({
      expiredKeys: [
        {
          id: 'key_exp',
          name: 'Expired Key',
          token: 'satset_key_expired',
          created_at: '2026-01-01T00:00:00Z',
          expires_at: '2026-04-01T00:00:00Z',
          last_used_at: null,
        },
      ],
    });
    mockGenerateApiKey.mockResolvedValue('satset_token_new');

    render(<ApiKeysManager />);

    expect(screen.getByText('Expired Key')).toBeInTheDocument();
    expect(screen.getByText('Kedaluwarsa')).toBeInTheDocument();

    // Test Regenerate
    const regenBtn = screen.getByRole('button', { name: /Regenerate/i });
    fireEvent.click(regenBtn);

    expect(screen.getByText('Regenerate API Key?')).toBeInTheDocument();
    expect(screen.getByText(/perbarui key di klien yang memakainya, yaitu satset CLI atau server MCP/i)).toBeInTheDocument();
    expect(screen.queryByText(/Obsidian/)).not.toBeInTheDocument();
    
    const confirmRegenBtn = screen.getByRole('button', { name: 'Regenerate' });
    fireEvent.click(confirmRegenBtn);

    expect(mockRevokeApiKey).toHaveBeenCalledWith('key_exp');
    await waitFor(() => {
      expect(mockGenerateApiKey).toHaveBeenCalledWith('Expired Key');
      expect(toast.success).toHaveBeenCalledWith('API key berhasil di-regenerate!');
    });

    // Test Delete
    const deleteBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-trash-2') || btn.querySelector('.lucide-trash2'))!;
    fireEvent.click(deleteBtn);

    expect(screen.getByText('Hapus API Key?')).toBeInTheDocument();

    const confirmDeleteBtn = screen.getByRole('button', { name: 'Hapus' });
    fireEvent.click(confirmDeleteBtn);

    expect(mockDeleteApiKey).toHaveBeenCalledWith('key_exp');
  });

  it('renders revoked keys list and deletes a key', async () => {
    setupMock({
      revokedKeys: [
        {
          id: 'key_rev',
          name: 'Revoked Key',
          token: 'satset_key_revoked_long_token',
          created_at: '2026-05-01T00:00:00Z',
          expires_at: null,
        },
      ],
    });

    render(<ApiKeysManager />);

    expect(screen.getByText('Revoked Keys')).toBeInTheDocument();
    // Masked token check: satset_key...
    expect(screen.getByText(/satset_key.*ok/i)).toBeInTheDocument();

    const deleteBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-trash-2') || btn.querySelector('.lucide-trash2'))!;
    fireEvent.click(deleteBtn);

    expect(screen.getByText('Delete API Key')).toBeInTheDocument();

    const confirmDeleteBtn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmDeleteBtn);

    expect(mockDeleteApiKey).toHaveBeenCalledWith('key_rev');
  });

  it('renders a revoked key whose row has no token (shape the D1 gateway returned)', () => {
    // Production crash 2026-11-29: maskToken read .length of an undefined token.
    setupMock({
      revokedKeys: [
        {
          id: 'key_rev',
          name: 'Old Sync Key',
          created_at: '2026-03-30T00:00:00Z',
          expires_at: null,
          last_used_at: null,
          revoked: true,
        },
      ],
    });

    render(<ApiKeysManager />);

    expect(screen.getByText('Old Sync Key')).toBeInTheDocument();
  });
});
