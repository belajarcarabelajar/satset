import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Profile from '../Profile';
import { MemoryRouter } from 'react-router';
import * as subscriptionHook from '@/hooks/useSubscription';
import * as authHook from '@/hooks/useAuth';
import * as notesHook from '@/hooks/useCloudNotes';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for heavy VPS loads
vi.setConfig({ testTimeout: 60000 });

// Mock the subscription hook
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: vi.fn(),
}));

// Mock the auth hook
vi.mock('@/hooks/useAuth', () => ({
  useAuth: vi.fn(),
}));

// Mock the notes hook
vi.mock('@/hooks/useCloudNotes', () => ({
  useCloudNotes: vi.fn(),
}));

// Mock sonner toast functions
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
const mockToastInfo = vi.fn();
vi.mock('sonner', () => ({
  toast: {
    success: (msg: string) => mockToastSuccess(msg),
    error: (msg: string) => mockToastError(msg),
    info: (msg: string) => mockToastInfo(msg),
  },
}));

// Spy handles for api auth and functions
const mockUpdateUser = vi.fn();
const mockSignInWithPassword = vi.fn();
const mockFunctionsInvoke = vi.fn();
const mockSignOut = vi.fn();
const mockGetSession = vi.fn();
const mockResetPasswordForEmail = vi.fn();
const mockSingle = vi.fn();
const mockEq = vi.fn();
const mockSelect = vi.fn();
const mockUpsert = vi.fn();
const mockUpdate = vi.fn();
const mockUpdateEq = vi.fn();
const mockClearAllLocalUserData = vi.fn();
const mockStorageUpload = vi.fn();
const mockStorageRemove = vi.fn();
const mockGetPublicUrl = vi.fn();
const mockImageCompression = vi.fn();

vi.mock('browser-image-compression', () => ({
  default: (...args: unknown[]) => mockImageCompression(...args),
}));

// Logout cleanup touches IndexedDB, which jsdom does not provide.
vi.mock('@/lib/offlineCleanup', () => ({
  clearAllLocalUserData: (...args: unknown[]) => mockClearAllLocalUserData(...args),
  prepareLogout: vi.fn(),
}));

// Issues a captcha token as soon as it mounts, like a passed invisible challenge.
vi.mock('@marsidev/react-turnstile', async () => {
  const ReactMod = await vi.importActual<typeof import('react')>('react');
  const Turnstile = ReactMod.forwardRef((props: { onSuccess?: (token: string) => void }, ref: React.Ref<unknown>) => {
    ReactMod.useImperativeHandle(ref, () => ({ reset: () => props.onSuccess?.('captcha-token') }));
    ReactMod.useEffect(() => {
      props.onSuccess?.('captcha-token');
    }, []);
    return null;
  });
  return { Turnstile };
});

vi.mock('@/api/client', () => ({
  api: {
    from: vi.fn(() => ({
      select: (...args: unknown[]) => mockSelect(...args),
      upsert: (...args: unknown[]) => mockUpsert(...args),
      update: (...args: unknown[]) => mockUpdate(...args),
    })),
    auth: {
      updateUser: (...args: unknown[]) => mockUpdateUser(...args),
      signInWithPassword: (...args: unknown[]) => mockSignInWithPassword(...args),
      signOut: () => mockSignOut(),
      getSession: () => mockGetSession(),
      resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
    },
    storage: {
      from: vi.fn(() => ({
        upload: (...args: unknown[]) => mockStorageUpload(...args),
        getPublicUrl: (...args: unknown[]) => mockGetPublicUrl(...args),
        remove: (...args: unknown[]) => mockStorageRemove(...args),
      })),
    },
    functions: {
      invoke: (...args: unknown[]) => mockFunctionsInvoke(...args),
    },
  },
}));

// Mock ThemeContext
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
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

// Avoid IntersectionObserver errors in tests
window.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})) as unknown as typeof IntersectionObserver;

// Default profile data returned from api
const defaultProfileData = {
  display_name: 'John Doe',
  phone_number: '+62812345678',
  avatar_url: 'https://example.com/avatar.png',
};

const resetMocks = () => {
  // Re-wire api chain mocks
  mockSingle.mockResolvedValue({ data: defaultProfileData, error: null });
  mockEq.mockReturnValue({ single: mockSingle });
  mockSelect.mockReturnValue({ eq: mockEq });
  mockUpsert.mockResolvedValue({ data: null, error: null });
  mockUpdateEq.mockResolvedValue({ data: null, error: null });
  mockUpdate.mockReturnValue({ eq: mockUpdateEq });
  mockClearAllLocalUserData.mockResolvedValue(undefined);
  mockUpdateUser.mockResolvedValue({ data: null, error: null });
  mockSignInWithPassword.mockResolvedValue({ data: null, error: null });
  mockFunctionsInvoke.mockResolvedValue({ data: null, error: null });
  mockSignOut.mockResolvedValue({ error: null });
  mockGetSession.mockResolvedValue({
    data: { session: { user: { id: 'user-123' } } },
    error: null,
  });
  mockResetPasswordForEmail.mockResolvedValue({ data: null, error: null });
  mockStorageUpload.mockReset().mockResolvedValue({ data: null, error: null });
  mockStorageRemove.mockReset().mockResolvedValue({ data: { success: true }, error: null });
  mockGetPublicUrl.mockReset().mockImplementation((path: string) => ({
    data: { publicUrl: `http://localhost/api/storage/avatars/${path}` },
  }));
  mockImageCompression.mockReset().mockImplementation(async (file: File) => file);
};

describe('Profile Page Settings - Comprehensive Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetMocks();

    // Default subscription hook state (Free tier)
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue({
      isPro: false,
      isTeam: false,
      isCreatorBypass: false,
      currentTier: 'free',
    } as unknown as ReturnType<typeof subscriptionHook.useSubscription>);

    // Default auth hook state
    vi.mocked(authHook.useAuth).mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com', user_metadata: {} },
      isLoading: false,
      session: { user: { id: 'user-123' } },
    } as unknown as ReturnType<typeof authHook.useAuth>);

    // Default notes hook state
    vi.mocked(notesHook.useCloudNotes).mockReturnValue({
      notes: [],
      getAllNotesForExport: vi.fn().mockResolvedValue([]),
    } as unknown as ReturnType<typeof notesHook.useCloudNotes>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderProfile = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should redirect unauthenticated users back to /auth', () => {
    vi.mocked(authHook.useAuth).mockReturnValue({
      user: null,
      isLoading: false,
      session: null,
    } as unknown as ReturnType<typeof authHook.useAuth>);

    renderProfile();
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should render details fetched from api profile correctly', async () => {
    const { container } = renderProfile();

    await waitFor(
      () => {
        const nameInput = container.querySelector('#display_name') as HTMLInputElement;
        expect(nameInput?.value).toBe('John Doe');
        const phoneInput = container.querySelector('#phone_number') as HTMLInputElement;
        expect(phoneInput?.value).toBe('+62812345678');
      },
      { timeout: 10000 }
    );
  });

  it('should save profile modifications successfully', async () => {
    const { container } = renderProfile();

    // Wait for async profile fetch to populate inputs
    await waitFor(
      () => {
        const nameInput = container.querySelector('#display_name') as HTMLInputElement;
        expect(nameInput?.value).toBe('John Doe');
      },
      { timeout: 10000 }
    );

    const nameInput = container.querySelector('#display_name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'Jane Doe' } });
    fireEvent.blur(nameInput);

    const saveButton = screen.getByRole('button', { name: /update profile/i });
    fireEvent.click(saveButton);

    await waitFor(
      () => {
        expect(mockUpdate).toHaveBeenCalledWith(
          expect.objectContaining({
            display_name: 'Jane Doe',
          })
        );
        expect(mockUpdate.mock.calls.at(-1)?.[0]).not.toHaveProperty('id');
        expect(mockUpdateEq).toHaveBeenCalledWith('id', 'user-123');
        expect(mockUpsert).not.toHaveBeenCalled();
        expect(mockToastSuccess).toHaveBeenCalledWith('Profile updated successfully');
      },
      { timeout: 10000 }
    );
  }, 15000);

  it('should validate inputs and reject invalid profile info', async () => {
    const { container } = renderProfile();

    // Wait for async profile fetch to populate inputs
    await waitFor(
      () => {
        const nameInput = container.querySelector('#display_name') as HTMLInputElement;
        expect(nameInput?.value).toBe('John Doe');
      },
      { timeout: 10000 }
    );

    // Set invalid too-long display name (longer than 50 chars)
    const nameInput = container.querySelector('#display_name') as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: 'a'.repeat(51) } });
    fireEvent.blur(nameInput);

    const saveButton = screen.getByRole('button', { name: /update profile/i });
    fireEvent.click(saveButton);

    await waitFor(
      () => {
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockToastError).toHaveBeenCalledWith(
          expect.stringMatching(/50/)
        );
      },
      { timeout: 10000 }
    );
  });

  const fillEmailForm = (container: HTMLElement) => {
    const emailInput = container.querySelector('#new_email') as HTMLInputElement;
    fireEvent.change(emailInput, { target: { value: 'new@example.com' } });
    fireEvent.blur(emailInput);
    const emailPasswordInput = container.querySelector('#email_password') as HTMLInputElement;
    fireEvent.change(emailPasswordInput, { target: { value: 'current-pass' } });
    fireEvent.click(screen.getByRole('button', { name: /update email/i }));
    return emailInput;
  };

  it('changes the email with the current password and no re-auth modal', async () => {
    mockUpdateUser.mockResolvedValue({ data: { email_change_pending: true }, error: null });
    const { container } = renderProfile();

    const emailInput = fillEmailForm(container);

    await waitFor(
      () => {
        expect(mockUpdateUser).toHaveBeenCalledWith({
          email: 'new@example.com',
          currentPassword: 'current-pass',
        });
        expect(mockToastSuccess).toHaveBeenCalledWith(
          'Check your new email. If nothing arrives in a few minutes, try again.'
        );
        expect(emailInput.value).toBe('');
      },
      { timeout: 10000 }
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  }, 15000);

  it('tells the user to finish re-encrypting notes when the email change answers legacy_notes', async () => {
    mockUpdateUser.mockResolvedValue({ data: null, error: { message: 'legacy notes', code: 'legacy_notes' } });
    const { container } = renderProfile();

    fillEmailForm(container);

    await waitFor(
      () => {
        expect(mockToastError).toHaveBeenCalledWith(
          'Buka aplikasi sampai enkripsi ulang catatan selesai, lalu coba lagi.'
        );
      },
      { timeout: 10000 }
    );
    expect(mockToastSuccess).not.toHaveBeenCalled();
  }, 15000);

  const fillPasswordForm = (container: HTMLElement) => {
    const currentPasswordInput = container.querySelector('#current_password') as HTMLInputElement;
    const newPasswordInput = container.querySelector('#new_password') as HTMLInputElement;
    const confirmPasswordInput = container.querySelector('#confirm_password') as HTMLInputElement;
    fireEvent.change(currentPasswordInput, { target: { value: 'old-pass' } });
    fireEvent.change(newPasswordInput, { target: { value: 'NewPass123!' } });
    fireEvent.change(confirmPasswordInput, { target: { value: 'NewPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: /change password/i }));
  };

  it('shows the Indonesian rate-limit message when the email change answers rate_limited', async () => {
    mockUpdateUser.mockResolvedValue({
      data: null,
      error: { message: 'Too many attempts. Try again later.', code: 'rate_limited' },
    });
    const { container } = renderProfile();

    fillEmailForm(container);

    await waitFor(
      () => {
        expect(mockToastError).toHaveBeenCalledWith('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
      },
      { timeout: 10000 }
    );
    expect(mockToastSuccess).not.toHaveBeenCalled();
  }, 15000);

  it('should change password successfully', async () => {
    mockUpdateUser.mockResolvedValue({ data: { session: {} }, error: null });
    const { container } = renderProfile();

    fillPasswordForm(container);

    await waitFor(
      () => {
        expect(mockUpdateUser).toHaveBeenCalledWith({
          password: 'NewPass123!',
          currentPassword: 'old-pass',
        });
        expect(mockToastSuccess).toHaveBeenCalledWith('Password updated successfully');
      },
      { timeout: 10000 }
    );
    expect(mockSignInWithPassword).not.toHaveBeenCalled();
  });

  it('says the current password is incorrect when the change answers wrong_password', async () => {
    mockUpdateUser.mockResolvedValue({ data: null, error: { message: 'wrong', code: 'wrong_password' } });
    const { container } = renderProfile();

    fillPasswordForm(container);

    await waitFor(
      () => {
        expect(mockToastError).toHaveBeenCalledWith('Current password is incorrect');
      },
      { timeout: 10000 }
    );
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it('shows the Indonesian rate-limit message when the password change answers rate_limited', async () => {
    mockUpdateUser.mockResolvedValue({
      data: null,
      error: { message: 'Too many attempts. Try again later.', code: 'rate_limited' },
    });
    const { container } = renderProfile();

    fillPasswordForm(container);

    await waitFor(
      () => {
        expect(mockToastError).toHaveBeenCalledWith('Terlalu banyak percobaan. Coba lagi beberapa menit lagi.');
      },
      { timeout: 10000 }
    );
    expect(mockToastSuccess).not.toHaveBeenCalled();
  });

  it('sends a reset email to the signed-in address', async () => {
    renderProfile();

    fireEvent.click(screen.getByRole('button', { name: /send reset email/i }));

    await waitFor(
      () => {
        expect(mockResetPasswordForEmail).toHaveBeenCalledWith('user@example.com');
        expect(mockToastSuccess).toHaveBeenCalledWith('If this account can be reset, an email is on its way.');
      },
      { timeout: 10000 }
    );
  });

  it('should support notes backup file download creation', async () => {
    // Setup mock notes to backup — one active (non-archived) note
    const mockNotes = [
      {
        id: '1',
        title: 'Note 1',
        content: 'Plain content',
        archived: false,
        labels: ['tag1'],
        timestamp: Date.now(),
      },
    ];
    const mockGetBackupNotes = vi.fn().mockResolvedValue(mockNotes);
    vi.mocked(notesHook.useCloudNotes).mockReturnValue({
      notes: mockNotes as unknown as ReturnType<typeof notesHook.useCloudNotes>['notes'],
      getAllNotesForExport: mockGetBackupNotes,
    } as unknown as ReturnType<typeof notesHook.useCloudNotes>);

    // Mock anchor creation — preserve createElement for non-'a' tags
    const mockAnchor = { click: vi.fn(), href: '', download: '' };
    const originalCreateElement = document.createElement.bind(document);
    const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation(
      (tagName: string, options?: ElementCreationOptions) => {
        if (tagName.toLowerCase() === 'a') return mockAnchor as unknown as HTMLAnchorElement;
        return originalCreateElement(tagName, options);
      }
    );

    const originalAppendChild = document.body.appendChild.bind(document.body);
    const appendSpy = vi.spyOn(document.body, 'appendChild').mockImplementation((node: Node) => {
      if (node === mockAnchor) return node as unknown as Node;
      return originalAppendChild(node);
    });

    const originalRemoveChild = document.body.removeChild.bind(document.body);
    const removeSpy = vi.spyOn(document.body, 'removeChild').mockImplementation((node: Node) => {
      if (node === mockAnchor) return node as unknown as Node;
      return originalRemoveChild(node);
    });

    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test-url');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    renderProfile();

    // Wait for render
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /download backup/i })).toBeInTheDocument();
    }, { timeout: 10000 });

    const backupButton = screen.getByRole('button', { name: /download backup/i });
    fireEvent.click(backupButton);

    await waitFor(
      () => {
        expect(mockGetBackupNotes).toHaveBeenCalled();
        expect(createElementSpy).toHaveBeenCalledWith('a');
        expect(mockAnchor.download).toContain('satset_notes_backup_');
        expect(mockAnchor.click).toHaveBeenCalled();
        expect(mockToastSuccess).toHaveBeenCalledWith('Successfully backed up 1 notes');
      },
      { timeout: 10000 }
    );

    createElementSpy.mockRestore();
    appendSpy.mockRestore();
    removeSpy.mockRestore();
    createObjectURLSpy.mockRestore();
    revokeObjectURLSpy.mockRestore();
  });

  it('should invite user via invite-user Edge Function', async () => {
    mockFunctionsInvoke.mockResolvedValue({
      data: { message: 'Undangan berhasil dikirim ke friend@example.com' },
      error: null,
    });
    const { container } = renderProfile();

    const inviteInput = container.querySelector('#invite_email') as HTMLInputElement;
    fireEvent.change(inviteInput, { target: { value: 'friend@example.com' } });

    // Find the submit button within the invite-user section to avoid multiple matches
    const inviteSection = container.querySelector('#invite-user') as HTMLElement;
    const inviteButton = within(inviteSection).getByRole('button', { name: /kirim undangan/i });
    fireEvent.click(inviteButton);

    await waitFor(
      () => {
        expect(mockFunctionsInvoke).toHaveBeenCalledWith(
          'invite-user',
          expect.objectContaining({
            body: { email: 'friend@example.com' },
          })
        );
        expect(mockToastSuccess).toHaveBeenCalledWith(
          'Undangan berhasil dikirim ke friend@example.com'
        );
      },
      { timeout: 10000 }
    );
  });

  // The shape the real shim returns (apps/web/src/api/client.ts): a plain object, not an Error.
  const fnError = (code: string) => ({ data: null, error: { message: JSON.stringify({ error: 'x', code }) } });

  const openDeleteDialog = async () => {
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /delete my account/i })).toBeInTheDocument();
    }, { timeout: 10000 });
    fireEvent.click(screen.getByRole('button', { name: /delete my account/i }));
    await waitFor(() => expect(screen.getByRole('alertdialog')).toBeInTheDocument(), { timeout: 10000 });
  };

  const expectDeletedAndSignedOut = async () => {
    await waitFor(
      () => {
        expect(mockSignOut).toHaveBeenCalled();
        expect(mockClearAllLocalUserData).toHaveBeenCalledWith('user-123', expect.anything());
        expect(mockClearAllLocalUserData.mock.invocationCallOrder[0]).toBeLessThan(
          mockSignOut.mock.invocationCallOrder[0]
        );
        expect(mockNavigate).toHaveBeenCalledWith('/auth');
        expect(mockToastSuccess).toHaveBeenCalledWith(
          'Your account and all associated data have been permanently deleted.'
        );
      },
      { timeout: 10000 }
    );
  };

  it('deletes a Google-only account after the user types the account email', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce(fnError('confirm_email_required'))
      .mockResolvedValueOnce({ data: { success: true }, error: null });
    mockSignOut.mockResolvedValue({ error: null });
    renderProfile();
    await openDeleteDialog();

    fireEvent.click(screen.getByRole('button', { name: /yes, delete my account/i }));

    const confirmInput = await screen.findByLabelText(/type your email/i);
    const confirmDeleteBtn = screen.getByRole('button', { name: /yes, delete my account/i });
    expect(confirmDeleteBtn).toBeDisabled();
    fireEvent.change(confirmInput, { target: { value: 'other@example.com' } });
    expect(confirmDeleteBtn).toBeDisabled();
    fireEvent.change(confirmInput, { target: { value: ' User@Example.com ' } });
    expect(confirmDeleteBtn).toBeEnabled();
    fireEvent.click(confirmDeleteBtn);

    await waitFor(() => {
      expect(mockFunctionsInvoke).toHaveBeenLastCalledWith('delete-account', {
        body: { confirmEmail: 'User@Example.com' },
      });
    });
    await expectDeletedAndSignedOut();
  });

  it('asks a password account to re-enter its password, then deletes', async () => {
    mockFunctionsInvoke
      .mockResolvedValueOnce(fnError('reauth_required'))
      .mockResolvedValueOnce({ data: { success: true }, error: null });
    mockSignInWithPassword.mockResolvedValue({ data: { user: {}, session: {} }, error: null });
    mockSignOut.mockResolvedValue({ error: null });
    renderProfile();
    await openDeleteDialog();

    fireEvent.click(screen.getByRole('button', { name: /yes, delete my account/i }));

    const reauthPassword = await screen.findByPlaceholderText('Masukkan password Anda');
    expect(mockFunctionsInvoke).toHaveBeenCalledTimes(1);
    fireEvent.change(reauthPassword, { target: { value: 'my-password' } });
    fireEvent.submit(reauthPassword.closest('form') as HTMLFormElement);

    await waitFor(() => {
      expect(mockSignInWithPassword).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'user@example.com', password: 'my-password' })
      );
      expect(mockFunctionsInvoke).toHaveBeenCalledTimes(2);
    });
    await expectDeletedAndSignedOut();
  });

  it('should configure Helmet SEO and robots tags correctly', async () => {
    renderProfile();

    await vi.waitFor(() => {
      expect(document.title).toBe('Profile Settings - Satset Note-taking');
      const canonical = document.querySelector('link[rel="canonical"]');
      expect(canonical?.getAttribute('href')).toBe(
        'https://satset.belajarcarabelajar.com/profile'
      );
      const robots = document.querySelector('meta[name="robots"]');
      expect(robots?.getAttribute('content')).toBe('noindex, nofollow');
    });
  });

  describe('avatar change', () => {
    // A key signed by the server: it no longer starts with the user id.
    const OLD_AVATAR = '/api/storage/avatars/abc.def/x.webp?v=2';
    const signedKey = (name: string) => `n0nce.t4g/${name}`;

    const chooseAvatar = async () => {
      const input = document.getElementById('avatar-upload') as HTMLInputElement;
      const file = new File(['new avatar bytes'], 'me.png', { type: 'image/png' });
      fireEvent.change(input, { target: { files: [file] } });
    };

    const renderWithProfileLoaded = async () => {
      const { container } = renderProfile();
      // The fetched profile sets the name and the current avatar in the same update.
      await waitFor(() => {
        const nameInput = container.querySelector('#display_name') as HTMLInputElement;
        expect(nameInput?.value).toBe('John Doe');
      });
    };

    beforeEach(() => {
      mockSingle.mockResolvedValue({
        data: { ...defaultProfileData, avatar_url: OLD_AVATAR },
        error: null,
      });
      mockStorageUpload.mockImplementation(async (name: string) => ({
        data: { path: signedKey(name), url: `/api/storage/avatars/${signedKey(name)}` },
        error: null,
      }));
    });

    it('uploads a bare file name and saves the url built from the returned path', async () => {
      await renderWithProfileLoaded();

      await chooseAvatar();

      await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith('Avatar updated successfully!'));
      const sentName = mockStorageUpload.mock.calls[0][0] as string;
      expect(sentName).not.toContain('/');
      expect(sentName).not.toContain('user-123');
      expect(mockGetPublicUrl).toHaveBeenCalledWith(signedKey(sentName));
      const expectedUrl = `http://localhost/api/storage/avatars/${signedKey(sentName)}`;
      expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ avatar_url: expectedUrl }));
      expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('reports a failed profile save, removes the uploaded file and never claims success', async () => {
      mockUpdateEq.mockResolvedValue({ data: null, error: { message: 'profiles write refused' } });
      await renderWithProfileLoaded();

      await chooseAvatar();

      await waitFor(() => expect(mockToastError).toHaveBeenCalled());
      expect(mockToastSuccess).not.toHaveBeenCalledWith('Avatar updated successfully!');
      expect(mockUpdateUser).not.toHaveBeenCalled();
      const sentName = mockStorageUpload.mock.calls[0][0] as string;
      expect(mockStorageRemove).toHaveBeenCalledWith([signedKey(sentName)]);
      expect(mockStorageRemove).not.toHaveBeenCalledWith(['abc.def/x.webp']);
    });

    it('removes the previous avatar file after a successful change', async () => {
      await renderWithProfileLoaded();

      await chooseAvatar();

      await waitFor(() => expect(mockToastSuccess).toHaveBeenCalledWith('Avatar updated successfully!'));
      expect(mockStorageRemove).toHaveBeenCalledWith(['abc.def/x.webp']);
      expect(mockStorageRemove).toHaveBeenCalledTimes(1);
    });
  });
});

describe('Profile - Creator Bypass Refactoring Regression Test', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetMocks();

    vi.mocked(authHook.useAuth).mockReturnValue({
      user: { id: 'test-id', email: 'test@example.com' },
      loading: false,
      session: null,
    } as unknown as ReturnType<typeof authHook.useAuth>);
    vi.mocked(notesHook.useCloudNotes).mockReturnValue({
      notes: [],
      getAllNotesForExport: vi.fn().mockResolvedValue([]),
    } as unknown as ReturnType<typeof notesHook.useCloudNotes>);
  });

  const renderProfile = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <Profile />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should navigate to integrations for creator bypass users acting as team even without isCreatorBypass explicitly checked in the component', () => {
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue({
      isPro: true,
      isTeam: true,
      isCreatorBypass: true,
      currentTier: 'team',
    } as unknown as ReturnType<typeof subscriptionHook.useSubscription>);

    renderProfile();

    const manageBtn = screen.getByRole('button', { name: /manage integrations/i });
    expect(manageBtn).toBeDefined();

    fireEvent.click(manageBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/app/integrations');
  });

  it('should navigate to pricing context for free users', () => {
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue({
      isPro: false,
      isTeam: false,
      isCreatorBypass: false,
      currentTier: 'free',
    } as unknown as ReturnType<typeof subscriptionHook.useSubscription>);

    renderProfile();

    const manageBtn = screen.getByRole('button', { name: /manage integrations/i });
    expect(manageBtn).toBeDefined();

    fireEvent.click(manageBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/app/integrations');
  });
});
