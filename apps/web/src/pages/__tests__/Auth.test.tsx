import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import { toast } from 'sonner';
import Auth from '../Auth';

expect.extend(matchers);

const mockReset = vi.fn();
let issuedTokens = 0;

vi.mock('@marsidev/react-turnstile', async () => {
  const ReactMod = await vi.importActual<typeof import('react')>('react');
  const Turnstile = ReactMod.forwardRef(
    (props: { onSuccess?: (token: string) => void }, ref: React.Ref<unknown>) => {
      ReactMod.useImperativeHandle(ref, () => ({ reset: mockReset }));
      return (
        <button
          type="button"
          data-testid="turnstile-issue"
          onClick={() => {
            issuedTokens += 1;
            props.onSuccess?.(`token-${issuedTokens}`);
          }}
        >
          captcha
        </button>
      );
    },
  );
  return { Turnstile };
});

const mockSignIn = vi.fn();
const mockSignUp = vi.fn();
const mockResetPassword = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    isLoading: false,
    signIn: mockSignIn,
    signUp: mockSignUp,
    resetPassword: mockResetPassword,
  }),
}));

const mockResend = vi.fn();
vi.mock('@/api/client', () => ({
  api: { auth: { signInWithOAuth: vi.fn(), resendVerification: (...args: unknown[]) => mockResend(...args) } },
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

const renderAuth = (path = '/auth') =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Auth />
      </MemoryRouter>
    </HelmetProvider>,
  );

const fillLogin = () => {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { name: 'email', value: 'user@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { name: 'password', value: 'WrongPass123' },
  });
};

const loginButton = () => screen.getByRole('button', { name: 'Login' });

describe('Auth page mode from the URL', () => {
  // /demo now sends visitors to /auth?mode=signup, so the link must land on the sign-up form.
  it('opens the sign-up form at /auth?mode=signup', () => {
    renderAuth('/auth?mode=signup');
    expect(screen.getByLabelText('Display Name')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign Up' })).toHaveAttribute('type', 'submit');
  });
});

describe('Auth page captcha token lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    issuedTokens = 0;
  });

  it('blocks login until the captcha widget issues a token', () => {
    renderAuth();
    fillLogin();
    expect(loginButton()).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    expect(loginButton()).toBeEnabled();
  });

  it('resets the widget and clears the token after a failed login, so the retry needs a new token', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    renderAuth();
    fillLogin();
    fireEvent.click(screen.getByTestId('turnstile-issue'));

    fireEvent.click(loginButton());

    await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(1));
    expect(mockSignIn).toHaveBeenCalledWith('user@example.com', 'WrongPass123', 'token-1');
    await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
    expect(loginButton()).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(loginButton());
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(2));
    expect(mockSignIn).toHaveBeenLastCalledWith('user@example.com', 'WrongPass123', 'token-2');
  });

  it('resets the widget and clears the token after a failed signup', async () => {
    mockSignUp.mockResolvedValue({ error: { message: 'User already registered' } });
    renderAuth();
    fireEvent.click(screen.getByRole('button', { name: /sign up/i }));
    mockReset.mockClear();

    fireEvent.change(screen.getByLabelText('Display Name'), {
      target: { name: 'displayName', value: 'Budi' },
    });
    fireEvent.change(screen.getByLabelText('Phone Number'), {
      target: { name: 'phoneNumber', value: '081234567890' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { name: 'email', value: 'user@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { name: 'password', value: 'StrongPass123' },
    });
    fireEvent.click(screen.getByTestId('turnstile-issue'));

    const signUpButton = screen.getByRole('button', { name: 'Sign Up' });
    expect(signUpButton).toBeEnabled();
    fireEvent.click(signUpButton);

    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeDisabled();
  });

  it('resets the widget when switching from Login to Sign Up, so Sign Up waits for a new token', () => {
    renderAuth();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    expect(loginButton()).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

    expect(mockReset).toHaveBeenCalledTimes(1);
    const signUpSubmit = screen.getByRole('button', { name: 'Sign Up' });
    expect(signUpSubmit).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeEnabled();
  });

  it('resets the widget when switching from Sign Up to Login, so Login waits for a new token', () => {
    renderAuth();
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));
    mockReset.mockClear();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    expect(screen.getByRole('button', { name: 'Sign Up' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Log In' }));

    expect(mockReset).toHaveBeenCalledTimes(1);
    expect(loginButton()).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    expect(loginButton()).toBeEnabled();
  });

  it('resets the widget and clears the token when signIn throws', async () => {
    // handleSubmit rethrows after its finally block; keep that rejection from
    // being reported as an unhandled error of this test run.
    const saved = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    const swallowed: unknown[] = [];
    process.on('unhandledRejection', (reason) => swallowed.push(reason));
    try {
      mockSignIn.mockRejectedValue(new Error('network down'));
      renderAuth();
      fillLogin();
      fireEvent.click(screen.getByTestId('turnstile-issue'));

      fireEvent.click(loginButton());

      await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
      expect(loginButton()).toBeDisabled();
      await new Promise((resolve) => setTimeout(resolve, 0));
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const listener of saved) process.on('unhandledRejection', listener);
    }
  });
});

const fillSignUp = () => {
  fireEvent.click(screen.getByRole('button', { name: /sign up/i }));
  fireEvent.change(screen.getByLabelText('Display Name'), { target: { name: 'displayName', value: 'Budi' } });
  fireEvent.change(screen.getByLabelText('Phone Number'), { target: { name: 'phoneNumber', value: '081234567890' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { name: 'email', value: 'user@example.com' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { name: 'password', value: 'StrongPass123' } });
};

describe('Auth page email verification', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    issuedTokens = 0;
  });

  it('shows the check-your-email state after signup and resends the link with a fresh captcha token', async () => {
    mockSignUp.mockResolvedValue({ error: null });
    mockResend.mockResolvedValue({ error: null });
    renderAuth();
    fillSignUp();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

    expect(await screen.findByRole('heading', { name: 'Cek email kamu' })).toBeInTheDocument();
    expect(screen.getByText('user@example.com')).toBeInTheDocument();
    const resend = screen.getByRole('button', { name: 'Kirim ulang link verifikasi' });
    expect(resend).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim ulang link verifikasi' }));

    await waitFor(() => expect(mockResend).toHaveBeenCalledWith('user@example.com', 'token-2'));
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Kalau email ini menunggu verifikasi, link baru sudah dikirim. Cek inbox dan folder spam.',
      ),
    );
    await waitFor(() => expect(screen.getByRole('button', { name: 'Kirim ulang link verifikasi' })).toBeDisabled());
  });

  it('offers the verification link after a failed login without saying the email is unverified', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid credentials' } });
    renderAuth();
    const hint = { name: 'Belum verifikasi email? Kirim ulang link' };
    expect(screen.queryByRole('button', hint)).toBeNull();
    fillLogin();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(loginButton());

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', hint));

    expect(await screen.findByRole('heading', { name: 'Cek email kamu' })).toBeInTheDocument();
    expect(screen.getByText('user@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kirim ulang link verifikasi' })).toBeInTheDocument();
    expect(mockResend).not.toHaveBeenCalled();
  });

  it('drops the verification hint when a Google sign-in error replaces the login error', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid credentials' } });
    renderAuth();
    fillLogin();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(loginButton());
    const hint = { name: 'Belum verifikasi email? Kirim ulang link' };
    expect(await screen.findByRole('button', hint)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /google/i }));

    expect(await screen.findByText('Failed to authenticate with Google')).toBeInTheDocument();
    expect(screen.queryByRole('button', hint)).toBeNull();
  });
});

describe('Auth page forgot password', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    issuedTokens = 0;
  });

  it('offers no Magic Link sign-in', () => {
    renderAuth();
    expect(screen.queryByText(/magic link/i)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Lupa Password?' }));
    expect(screen.queryByText(/magic link/i)).toBeNull();
  });

  it('sends the reset request with the email and a fresh captcha token, then resets the widget', async () => {
    mockResetPassword.mockResolvedValue({ error: null });
    renderAuth();
    fireEvent.click(screen.getByRole('button', { name: 'Lupa Password?' }));
    mockReset.mockClear();
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'user@example.com' } });
    expect(screen.getByRole('button', { name: 'Kirim Link Reset' })).toBeDisabled();

    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(screen.getByRole('button', { name: 'Kirim Link Reset' }));

    await waitFor(() => expect(mockResetPassword).toHaveBeenCalledWith('user@example.com', 'token-1'));
    await waitFor(() => expect(mockReset).toHaveBeenCalledTimes(1));
    expect(toast.success).toHaveBeenCalledWith('Email reset password telah dikirim. Silakan cek inbox Anda.');
    expect(screen.getByRole('button', { name: 'Kirim Link Reset' })).toBeDisabled();
  });
});

describe('Auth page rate limit', () => {
  const LIMITED = 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.';

  beforeEach(() => {
    vi.clearAllMocks();
    issuedTokens = 0;
  });

  it('shows the Indonesian rate-limit message when login answers rate_limited', async () => {
    mockSignIn.mockResolvedValue({
      error: { message: 'Too many attempts. Try again later.', code: 'rate_limited' },
    });
    renderAuth();
    fillLogin();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(loginButton());

    expect(await screen.findByText(LIMITED)).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(LIMITED);
  });

  it('shows the Indonesian rate-limit message when signup is limited', async () => {
    mockSignUp.mockResolvedValue({ error: { message: 'Too many attempts. Try again later.', code: 'rate_limited', retryAfter: 600 } });
    renderAuth();
    fillSignUp();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign Up' }));

    const inTenMinutes = 'Terlalu banyak percobaan. Coba lagi dalam 10 menit.';
    expect(await screen.findByText(inTenMinutes)).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith(inTenMinutes);
  });

  it('keeps other login errors unchanged', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid credentials', code: 'invalid_credentials' } });
    renderAuth();
    fillLogin();
    fireEvent.click(screen.getByTestId('turnstile-issue'));
    fireEvent.click(loginButton());

    expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
    expect(toast.error).toHaveBeenCalledWith('Invalid credentials');
  });
});
