import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import AuthConfirm from '../AuthConfirm';

expect.extend(matchers);

const mockVerify = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { verifyEmail: (...args: unknown[]) => mockVerify(...args) } },
}));

const renderAt = (url: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <AuthConfirm />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('AuthConfirm email verification landing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not verify on page load, so a mail scanner opening the link verifies nothing', () => {
    renderAt('/auth/confirm?token=ev1.abc.def');
    expect(mockVerify).not.toHaveBeenCalled();
    expect(screen.queryByText('Email terverifikasi')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verifikasi email' })).toBeInTheDocument();
  });

  it('verifies on click and shows success only after the server confirms', async () => {
    mockVerify.mockResolvedValue({ error: null });
    renderAt('/auth/confirm?token=ev1.abc.def');

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi email' }));

    expect(await screen.findByText('Email terverifikasi')).toBeInTheDocument();
    expect(mockVerify).toHaveBeenCalledWith('ev1.abc.def', 'rahasia-123');
  });

  it('shows the failure when the link is invalid or expired', async () => {
    mockVerify.mockResolvedValue({ error: { message: 'Invalid or expired link', code: 'invalid_token' } });
    renderAt('/auth/confirm?token=ev1.bad');

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi email' }));

    expect(await screen.findByText(/tidak valid atau sudah kedaluwarsa/)).toBeInTheDocument();
    expect(screen.queryByText('Email terverifikasi')).not.toBeInTheDocument();
  });

  it('keeps the button disabled until a password is typed', () => {
    renderAt('/auth/confirm?token=ev1.abc.def');
    expect(screen.getByRole('button', { name: 'Verifikasi email' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } });
    expect(screen.getByRole('button', { name: 'Verifikasi email' })).toBeEnabled();
  });

  it('shows the wrong-password message and lets the user try again', async () => {
    mockVerify.mockResolvedValue({ error: { message: 'Wrong password', code: 'wrong_password' } });
    renderAt('/auth/confirm?token=ev1.abc.def');

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'salah' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi email' }));

    expect(await screen.findByText(/Password salah/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Verifikasi email' })).toBeInTheDocument();
    expect(screen.queryByText('Email terverifikasi')).not.toBeInTheDocument();
  });

  it('shows the failure without a token', () => {
    renderAt('/auth/confirm');
    expect(screen.getByText(/tidak valid atau sudah kedaluwarsa/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Verifikasi email' })).not.toBeInTheDocument();
  });
});
