import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Mock react-router
const mockNavigate = vi.fn();
const mockToken = vi.fn().mockReturnValue('test-token-123');
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ token: mockToken() }),
  };
});

// Mock sharedNoteApi
const mockGetSharedNoteByToken = vi.fn();
vi.mock('@/api/sharedNoteApi', () => ({
  sharedNoteApi: {
    getSharedNoteByToken: (token: string) => mockGetSharedNoteByToken(token),
  },
}));

// Mock sharedNoteCrypto
const mockDecryptContent = vi.fn();
const mockImportKeyFromHex = vi.fn();
vi.mock('@/utils/sharedNoteCrypto', () => ({
  decryptContent: (enc: string, nonce: string, key: unknown) => mockDecryptContent(enc, nonce, key),
  importKeyFromHex: (hex: string) => mockImportKeyFromHex(hex),
}));

// Mock supabase client
const mockGetUser = vi.fn();
const mockRpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: () => mockGetUser(),
    },
    rpc: (fn: string, params: unknown) => mockRpc(fn, params),
    from: () => ({ select: () => ({ eq: () => mockUserKeys() }) }),
  },
}));

// The device key store is IndexedDB; the test hands out a real non-extractable AES key instead.
const mockDeviceKeyGet = vi.fn();
const mockUserKeys = vi.fn();
vi.mock('@/hooks/useE2ee', () => ({
  deviceKeyStore: { get: (id: string) => mockDeviceKeyGet(id) },
}));

// Mock sonner toast
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (msg: string) => mockToastSuccess(msg),
    error: (msg: string) => mockToastError(msg),
  },
}));

import SharedNoteView from '../SharedNoteView';

describe('SharedNoteView Page - Comprehensive Integration Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockToken.mockReturnValue('test-token-123');
    mockGetUser.mockResolvedValue({ data: { user: null } });
    // q83vEg is base64url for the bytes ab cd ef 12.
    window.history.pushState({}, '', '/s/test-token-123#k=q83vEg');
    window.location.hash = '#k=q83vEg';
    mockDeviceKeyGet.mockImplementation(async () =>
      crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']),
    );
    mockUserKeys.mockResolvedValue({ data: [{ key_id: 'key-1' }], error: null });

    // Mock clipboard API
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      writable: true,
      configurable: true,
    });

    // Mock sessionStorage
    Object.defineProperty(window, 'sessionStorage', {
      value: {
        setItem: vi.fn(),
        getItem: vi.fn(),
        removeItem: vi.fn(),
        clear: vi.fn(),
      },
      writable: true,
      configurable: true,
    });
  });

  const renderSharedNoteView = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <SharedNoteView />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render loading state initially', () => {
    mockGetSharedNoteByToken.mockReturnValue(new Promise(() => {})); // Never resolves
    renderSharedNoteView();

    expect(screen.getByText('Decrypting note...')).toBeInTheDocument();
  });

  it('should render error if token is missing', async () => {
    mockToken.mockReturnValue(undefined);
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Invalid Link')).toBeInTheDocument();
    });
  });

  it('should render error if decryption key is missing in URL hash', async () => {
    window.location.hash = '';
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Missing Decryption Key')).toBeInTheDocument();
    });
    expect(screen.getByText(/kunci tidak ada di link/i)).toBeInTheDocument();
    expect(mockGetSharedNoteByToken).not.toHaveBeenCalled();
  });

  it('should treat an old hex fragment without k= as a missing key', async () => {
    window.location.hash = '#abc123key';
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText(/kunci tidak ada di link/i)).toBeInTheDocument();
    });
  });

  it('should pass the #k= key to decryption as hex', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [{ encrypted_content: 'e', nonce: 'n', created_at: '2026-05-22T00:00:00Z', expires_at: null, view_count: 1, visibility: 'public' }],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(JSON.stringify({ title: 'T', content: 'C' }));
    renderSharedNoteView();

    await waitFor(() => {
      expect(mockImportKeyFromHex).toHaveBeenCalledWith('abcdef12');
    });
  });

  it('should map SHARE_NOT_FOUND from the server to the not found message', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({ data: null, error: { message: 'SHARE_NOT_FOUND' } });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Note Not Found')).toBeInTheDocument();
    });
  });

  it('should render error if RPC call fails with team access denied', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: null,
      error: { message: 'TEAM_ACCESS_DENIED' },
    });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Team Access Only')).toBeInTheDocument();
    });
  });

  it('should render error if RPC call fails with private access denied', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: null,
      error: { message: 'PRIVATE_ACCESS_DENIED' },
    });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Private Note')).toBeInTheDocument();
    });
  });

  it('should render error if RPC call fails with auth required and handle login redirect', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: null,
      error: { message: 'AUTH_REQUIRED' },
    });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Login Required')).toBeInTheDocument();
    });

    const loginButton = screen.getByRole('button', { name: /Login to View/i });
    fireEvent.click(loginButton);

    // The #k= share key never goes into storage; only the path is kept.
    expect(window.sessionStorage.setItem).toHaveBeenCalledWith('satset_return_url', '/s/test-token-123');
    expect(JSON.stringify(vi.mocked(window.sessionStorage.setItem).mock.calls)).not.toContain('#k=');
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should render error if note is not found or expired', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [],
      error: null,
    });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Note Not Found')).toBeInTheDocument();
    });
  });

  it('should render error if note is rate limited', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: null,
      error: { message: 'RATE_LIMIT_EXCEEDED' },
    });
    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Too Many Requests')).toBeInTheDocument();
    });
  });

  it('should render error if decryption fails', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockRejectedValue(new Error('Cipher mismatch'));

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Decryption Failed')).toBeInTheDocument();
    });
  });

  it('should render error if content fails to parse after decryption', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue('invalid-non-json-content');

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText('Content Error')).toBeInTheDocument();
    });
  });

  it('should render decrypted content on successful loading', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'team',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Success Shared Note Title',
        content: 'This is the decrypted content in **markdown** with a [link](https://test.com)!',
      })
    );

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Success Shared Note Title' })).toBeInTheDocument();
    });

    expect(screen.getByText(/This is the decrypted content in/)).toBeInTheDocument();
    expect(screen.getByText('markdown').tagName).toBe('B');
    expect(screen.getByRole('link', { name: 'link' })).toHaveAttribute('href', 'https://test.com');
    expect(screen.getByText('Team')).toBeInTheDocument();
  });

  it('should support copy to clipboard action', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Copy Note Title',
        content: 'Content to copy to clipboard',
      })
    );

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Copy Note Title' })).toBeInTheDocument();
    });

    const copyButton = screen.getByRole('button', { name: /Copy/i });
    fireEvent.click(copyButton);

    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Content to copy to clipboard');
    expect(mockToastSuccess).toHaveBeenCalledWith('Content copied to clipboard!');
  });

  it('should redirect unauthenticated users to auth when trying to import', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Import Note Title',
        content: 'Content to import',
      })
    );

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Import Note Title' })).toBeInTheDocument();
    });

    const importButton = screen.getByRole('button', { name: /Import to Satset/i });
    fireEvent.click(importButton);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Please login first to import this note to your account.');
      expect(mockNavigate).toHaveBeenCalledWith('/auth');
    });
  });

  it('should trigger RPC import and redirect on successful authenticated import', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Import Success Title',
        content: 'Content to import',
      })
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: 'auth-user-999' } } });
    mockRpc.mockResolvedValue({ data: { id: 'imported-note-xyz' }, error: null });

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Import Success Title' })).toBeInTheDocument();
    });

    const importButton = screen.getByRole('button', { name: /Import to Satset/i });
    fireEvent.click(importButton);

    await waitFor(() => {
      expect(mockRpc).toHaveBeenCalledWith('import_shared_note', expect.objectContaining({ p_token: 'test-token-123' }));
      const params = mockRpc.mock.calls[0][1] as Record<string, string>;
      expect(params.p_title.startsWith('v3|key-1|')).toBe(true);
      expect(params.p_content.startsWith('v3|key-1|')).toBe(true);
      expect(JSON.stringify(params)).not.toContain('Import Success Title');
      expect(JSON.stringify(params)).not.toContain('Content to import');
      expect(mockToastSuccess).toHaveBeenCalledWith('Note imported successfully!');
      expect(mockNavigate).toHaveBeenCalledWith('/app?note=imported-note-xyz');
    });
  });

  it('opens the app without a note id when the import RPC returns no id', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Import No Id Title',
        content: 'Content to import',
      })
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: 'auth-user-999' } } });
    mockRpc.mockResolvedValue({ data: null, error: null });

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Import No Id Title' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Import to Satset/i }));

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/app');
    });
    expect(mockNavigate).not.toHaveBeenCalledWith('/app?note=undefined');
  });

  it('should show error toast if import RPC returns limit exceeded error', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Import Limit Title',
        content: 'Content to import',
      })
    );
    mockGetUser.mockResolvedValue({ data: { user: { id: 'auth-user-999' } } });
    mockRpc.mockResolvedValue({ data: null, error: { message: 'IMPORT_LIMIT_EXCEEDED' } });

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Import Limit Title' })).toBeInTheDocument();
    });

    const importButton = screen.getByRole('button', { name: /Import to Satset/i });
    fireEvent.click(importButton);

    await waitFor(() => {
      expect(mockToastError).toHaveBeenCalledWith('Daily import limit reached (50/day). Please try again tomorrow.');
    });
  });

  it('should render urgent warning banner when note is expiring soon', async () => {
    // Generate expires_at for 1 hour from now
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();

    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: soon,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'Expiring Note Title',
        content: 'This note is about to expire.',
      })
    );

    renderSharedNoteView();

    await waitFor(() => {
      expect(screen.getByText(/Expires in 59 minutes/)).toBeInTheDocument();
    });
  });

  it('should inject correct Helmet SEO head attributes', async () => {
    mockGetSharedNoteByToken.mockResolvedValue({
      data: [
        {
          encrypted_content: 'enc-blob',
          nonce: 'nonce-blob',
          created_at: '2026-05-22T00:00:00Z',
          expires_at: null,
          view_count: 10,
          visibility: 'public',
        },
      ],
      error: null,
    });
    mockImportKeyFromHex.mockResolvedValue({} as CryptoKey);
    mockDecryptContent.mockResolvedValue(
      JSON.stringify({
        title: 'SEO Shared Note Title',
        content: 'This is the content.',
      })
    );

    renderSharedNoteView();

    await waitFor(() => {
      expect(document.title).toBe('SEO Shared Note Title - Shared Note');
    });
  });
});
