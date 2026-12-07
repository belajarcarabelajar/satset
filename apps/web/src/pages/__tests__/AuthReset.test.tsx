import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import AuthReset from '../AuthReset';

expect.extend(matchers);

const mockResetPassword = vi.fn();
vi.mock('@/api/client', () => ({
  api: { auth: { resetPassword: (...args: unknown[]) => mockResetPassword(...args) } },
}));

const INVALID = 'Link reset tidak valid atau sudah kedaluwarsa. Minta link baru dari halaman login.';

const renderAt = (url: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
        <AuthReset />
      </MemoryRouter>
    </HelmetProvider>,
  );

const fillAndSubmit = (password: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText('Password baru'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Ulangi password baru'), { target: { value: confirm } });
  fireEvent.click(screen.getByRole('button', { name: 'Simpan password' }));
};

describe('AuthReset password reset landing', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not call the server on page load', () => {
    renderAt('/auth/reset?token=pr1.abc.def');
    expect(mockResetPassword).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Password baru')).toBeInTheDocument();
    expect(screen.getByLabelText('Ulangi password baru')).toBeInTheDocument();
  });

  it('blocks a confirmation that does not match before calling the server', () => {
    renderAt('/auth/reset?token=pr1.abc.def');
    fillAndSubmit('StrongPass123', 'StrongPass124');
    expect(screen.getByText('Password tidak sama')).toBeInTheDocument();
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it('blocks a weak password before calling the server', () => {
    renderAt('/auth/reset?token=pr1.abc.def');
    fillAndSubmit('weak', 'weak');
    expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(mockResetPassword).not.toHaveBeenCalled();
  });

  it('sends the token and the new password, then shows the done state', async () => {
    mockResetPassword.mockResolvedValue({ error: null });
    renderAt('/auth/reset?token=pr1.abc.def');
    fillAndSubmit('StrongPass123', 'StrongPass123');

    expect(await screen.findByRole('heading', { name: 'Password berhasil diganti' })).toBeInTheDocument();
    expect(mockResetPassword).toHaveBeenCalledWith('pr1.abc.def', 'StrongPass123');
    expect(screen.getByRole('button', { name: 'Ke halaman login' })).toBeInTheDocument();
  });

  it('shows the invalid-link text when the server rejects the token', async () => {
    mockResetPassword.mockResolvedValue({ error: { message: 'Invalid or expired link', code: 'invalid_token' } });
    renderAt('/auth/reset?token=pr1.bad');
    fillAndSubmit('StrongPass123', 'StrongPass123');

    expect(await screen.findByText(INVALID)).toBeInTheDocument();
    expect(screen.queryByLabelText('Password baru')).not.toBeInTheDocument();
  });

  it('shows the server message under the field when the server calls the password weak', async () => {
    mockResetPassword.mockResolvedValue({ error: { message: 'Password too common', code: 'weak_password' } });
    renderAt('/auth/reset?token=pr1.abc.def');
    fillAndSubmit('StrongPass123', 'StrongPass123');

    expect(await screen.findByText('Password too common')).toBeInTheDocument();
    expect(screen.getByLabelText('Password baru')).toBeInTheDocument();
  });

  it('shows the invalid-link text without a token and offers no form', () => {
    renderAt('/auth/reset');
    expect(screen.getByText(INVALID)).toBeInTheDocument();
    expect(screen.queryByLabelText('Password baru')).not.toBeInTheDocument();
    expect(mockResetPassword).not.toHaveBeenCalled();
  });
});
