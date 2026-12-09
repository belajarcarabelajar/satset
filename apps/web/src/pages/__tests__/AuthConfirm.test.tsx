import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import AuthConfirm from '../AuthConfirm';

expect.extend(matchers);

const mockVerify = vi.fn();
const mockConfirmEmailChange = vi.fn();
vi.mock('@/api/client', () => ({
  api: {
    auth: {
      verifyEmail: (...args: unknown[]) => mockVerify(...args),
      confirmEmailChange: (...args: unknown[]) => mockConfirmEmailChange(...args),
    },
  },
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

  it('stays on the form with the rate limit text when verification is rate limited', async () => {
    mockVerify.mockResolvedValue({ error: { message: 'Too many attempts', code: 'rate_limited', retryAfter: 600 } });
    renderAt('/auth/confirm?token=ev1.abc.def');

    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'rahasia-123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi email' }));

    expect(await screen.findByText('Terlalu banyak percobaan. Coba lagi dalam 10 menit.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.queryByText(/tidak valid atau sudah kedaluwarsa/)).not.toBeInTheDocument();
  });

  it('shows the failure without a token', () => {
    renderAt('/auth/confirm');
    expect(screen.getByText(/tidak valid atau sudah kedaluwarsa/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Verifikasi email' })).not.toBeInTheDocument();
  });
});

const submitEmailChange = (password: string) => {
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: 'Konfirmasi email' }));
};

describe('AuthConfirm email change link', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows the email-change form for an ec1 token without calling the server', () => {
    renderAt('/auth/confirm?token=ec1.abc.def');
    expect(screen.getByRole('heading', { name: 'Konfirmasi email baru' })).toBeInTheDocument();
    expect(
      screen.getByText('Masukkan password akun Satset kamu untuk memindahkan akun ke alamat email ini.'),
    ).toBeInTheDocument();
    expect(mockConfirmEmailChange).not.toHaveBeenCalled();
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('calls confirmEmailChange, not verifyEmail, and shows the success text', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: null });
    renderAt('/auth/confirm?token=ec1.abc.def');
    submitEmailChange('rahasia-123');

    expect(await screen.findByRole('heading', { name: 'Email berhasil diganti' })).toBeInTheDocument();
    expect(screen.getByText('Silakan login dengan email baru dan password kamu.')).toBeInTheDocument();
    expect(mockConfirmEmailChange).toHaveBeenCalledWith('ec1.abc.def', 'rahasia-123');
    expect(mockVerify).not.toHaveBeenCalled();
  });

  it('shows the taken-address text when another account owns the new email', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: { message: 'Email taken', code: 'email_taken' } });
    renderAt('/auth/confirm?token=ec1.abc.def');
    submitEmailChange('rahasia-123');

    expect(await screen.findByText('Alamat email ini sudah dipakai akun lain.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Konfirmasi email' })).not.toBeInTheDocument();
  });

  it('tells the user to finish re-encrypting notes when the server answers legacy_notes', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: { message: 'Legacy notes', code: 'legacy_notes' } });
    renderAt('/auth/confirm?token=ec1.abc.def');
    submitEmailChange('rahasia-123');

    expect(
      await screen.findByText(
        'Buka aplikasi dengan email lama sampai enkripsi ulang catatan selesai, lalu buka tautan ini lagi.',
      ),
    ).toBeInTheDocument();
  });

  it('shows the invalid-link text for any other error', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: { message: 'Invalid or expired link', code: 'invalid_token' } });
    renderAt('/auth/confirm?token=ec1.bad');
    submitEmailChange('rahasia-123');

    expect(await screen.findByText(/tidak valid atau sudah kedaluwarsa/)).toBeInTheDocument();
  });

  it('stays on the form with the wrong-password text', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: { message: 'Wrong password', code: 'wrong_password' } });
    renderAt('/auth/confirm?token=ec1.abc.def');
    submitEmailChange('salah');

    expect(await screen.findByText('Password salah. Coba lagi.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Konfirmasi email' })).toBeInTheDocument();
    expect(screen.queryByText('Email berhasil diganti')).not.toBeInTheDocument();
  });

  it('stays on the form with the rate limit text when the email change is rate limited', async () => {
    mockConfirmEmailChange.mockResolvedValue({ error: { message: 'Too many attempts', code: 'rate_limited', retryAfter: 600 } });
    renderAt('/auth/confirm?token=ec1.abc.def');
    submitEmailChange('rahasia-123');

    expect(await screen.findByText('Terlalu banyak percobaan. Coba lagi dalam 10 menit.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.queryByText(/tidak valid atau sudah kedaluwarsa/)).not.toBeInTheDocument();
  });
});
