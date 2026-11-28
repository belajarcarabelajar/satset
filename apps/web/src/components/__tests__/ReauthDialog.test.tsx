import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ReauthDialog } from '../ReauthDialog';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock Dialog to bypass Radix UI JSDOM Portal constraints
vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: { children: React.ReactNode; open: boolean }) => open ? <div data-testid="dialog">{children}</div> : null,
  DialogContent: ({ children, className }: { children: React.ReactNode; className?: string }) => <div data-testid="dialog-content" className={className}>{children}</div>,
  DialogDescription: ({ children }: { children: React.ReactNode }) => <div data-testid="dialog-description">{children}</div>,
  DialogFooter: ({ children, className }: { children: React.ReactNode; className?: string }) => <div data-testid="dialog-footer" className={className}>{children}</div>,
  DialogHeader: ({ children }: { children: React.ReactNode }) => <div data-testid="dialog-header">{children}</div>,
  DialogTitle: ({ children, className }: { children: React.ReactNode; className?: string }) => <div data-testid="dialog-title" className={className}>{children}</div>,
}));

// Issues a captcha token as soon as it mounts, like a passed invisible challenge,
// or reports a load failure when turnstileMock.fail is set.
const turnstileMock = vi.hoisted(() => ({ fail: false }));
vi.mock('@marsidev/react-turnstile', async () => {
  const ReactMod = await vi.importActual<typeof import('react')>('react');
  const Turnstile = ReactMod.forwardRef((props: { onSuccess?: (token: string) => void; onError?: () => void }, ref: React.Ref<unknown>) => {
    ReactMod.useImperativeHandle(ref, () => ({ reset: () => props.onSuccess?.('captcha-token') }));
    ReactMod.useEffect(() => {
      if (turnstileMock.fail) props.onError?.();
      else props.onSuccess?.('captcha-token');
    }, []);
    return null;
  });
  return { Turnstile };
});

// Mock Supabase client
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      signInWithPassword: vi.fn(),
    },
  },
}));

// Mock toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

describe('ReauthDialog - Robust Password Confirmation Dialog Tests', () => {
  const mockUserEmail = 'user@example.com';
  const mockActionLabel = 'Ekspor Enkripsi';
  const mockOnOpenChange = vi.fn();
  const mockOnSuccess = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderReauthDialog = (open = true, description?: string) => {
    return render(
      <ReauthDialog
        open={open}
        onOpenChange={mockOnOpenChange}
        userEmail={mockUserEmail}
        actionLabel={mockActionLabel}
        description={description}
        onSuccess={mockOnSuccess}
      />
    );
  };

  it('renders nothing when open is false', () => {
    renderReauthDialog(false);
    expect(screen.queryByTestId('dialog')).not.toBeInTheDocument();
  });

  it('renders correctly when open is true', () => {
    renderReauthDialog(true);
    expect(screen.getByTestId('dialog')).toBeInTheDocument();
    expect(screen.getByText('Konfirmasi Identitas')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Masukkan password Anda')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batal' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Konfirmasi' })).toBeInTheDocument();
  });

  it('renders default action label description if custom description is omitted', () => {
    renderReauthDialog(true);
    expect(screen.getByTestId('dialog-description')).toHaveTextContent(
      `Masukkan password Anda untuk melanjutkan: ${mockActionLabel}`
    );
  });

  it('renders custom description if provided', () => {
    renderReauthDialog(true, 'Custom warning description message.');
    expect(screen.getByTestId('dialog-description')).toHaveTextContent('Custom warning description message.');
  });

  it('prevents submission and displays custom local validation error when password is empty', async () => {
    renderReauthDialog(true);

    const form = screen.getByPlaceholderText('Masukkan password Anda').closest('form');
    expect(form).toBeInTheDocument();

    if (form) {
      fireEvent.submit(form);
    }

    expect(screen.getByText('Password tidak boleh kosong')).toBeInTheDocument();
    expect(supabase.auth.signInWithPassword).not.toHaveBeenCalled();
  });

  it('displays authentication error if password verification fails', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: { message: 'Invalid credentials', status: 400, name: 'AuthError' },
    });

    renderReauthDialog(true);

    const input = screen.getByPlaceholderText('Masukkan password Anda');
    fireEvent.change(input, { target: { value: 'wrongpassword' } });

    const form = input.closest('form');
    if (form) {
      await React.act(async () => {
        fireEvent.submit(form);
      });
    }

    expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
      email: mockUserEmail,
      password: 'wrongpassword',
      options: { captchaToken: 'captcha-token' },
    });

    expect(screen.getByText('Password salah. Silakan coba lagi.')).toBeInTheDocument();
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('resets local validation error when user types into the password input', async () => {
    renderReauthDialog(true);

    const input = screen.getByPlaceholderText('Masukkan password Anda');
    const form = input.closest('form');
    if (form) {
      fireEvent.submit(form);
    }

    expect(screen.getByText('Password tidak boleh kosong')).toBeInTheDocument();

    // Type a character
    fireEvent.change(input, { target: { value: 'a' } });

    // The validation error should disappear
    expect(screen.queryByText('Password tidak boleh kosong')).not.toBeInTheDocument();
  });

  it('clears credentials, closes dialog, and invokes onSuccess callback on successful verification', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: {} as unknown as import('@supabase/supabase-js').User, session: {} as unknown as import('@supabase/supabase-js').Session },
      error: null,
    });

    renderReauthDialog(true);

    const input = screen.getByPlaceholderText('Masukkan password Anda');
    fireEvent.change(input, { target: { value: 'correctpassword123' } });

    const form = input.closest('form');
    if (form) {
      await React.act(async () => {
        fireEvent.submit(form);
      });
    }

    expect(toast.success).toHaveBeenCalledWith('Verifikasi berhasil');
    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
    expect(mockOnSuccess).toHaveBeenCalledTimes(1);
    expect(input).toHaveValue('');
  });

  it('handles verification exception throwing state gracefully', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockRejectedValue(new Error('Network anomaly'));

    renderReauthDialog(true);

    const input = screen.getByPlaceholderText('Masukkan password Anda');
    fireEvent.change(input, { target: { value: 'correctpassword' } });

    const form = input.closest('form');
    if (form) {
      await React.act(async () => {
        fireEvent.submit(form);
      });
    }

    expect(screen.getByText('Network anomaly')).toBeInTheDocument();
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('clears password and error and closes modal when cancel button is clicked', () => {
    renderReauthDialog(true);

    const input = screen.getByPlaceholderText('Masukkan password Anda');
    fireEvent.change(input, { target: { value: 'somepass' } });

    // Trigger validation error
    const form = input.closest('form');
    if (form) {
      fireEvent.change(input, { target: { value: '' } });
      fireEvent.submit(form);
    }
    expect(screen.getByText('Password tidak boleh kosong')).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: 'Batal' });
    fireEvent.click(cancelBtn);

    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
    expect(input).toHaveValue('');
    expect(screen.queryByText('Password tidak boleh kosong')).not.toBeInTheDocument();
  });

  it('sends the captcha token with the re-authentication login', async () => {
    vi.mocked(supabase.auth.signInWithPassword).mockResolvedValue({
      data: { user: null, session: null },
      error: null,
    } as never);
    renderReauthDialog(true);

    fireEvent.change(screen.getByPlaceholderText('Masukkan password Anda'), { target: { value: 'rahasia' } });
    fireEvent.submit(screen.getByPlaceholderText('Masukkan password Anda').closest('form') as HTMLFormElement);

    await vi.waitFor(() => {
      expect(supabase.auth.signInWithPassword).toHaveBeenCalledWith({
        email: mockUserEmail,
        password: 'rahasia',
        options: { captchaToken: 'captcha-token' },
      });
    });
  });

  it('shows a visible hint when the captcha fails to load', async () => {
    turnstileMock.fail = true;
    try {
      renderReauthDialog(true);

      expect(await screen.findByText(/verifikasi keamanan gagal dimuat/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Konfirmasi' })).toBeDisabled();
    } finally {
      turnstileMock.fail = false;
    }
  });
});
