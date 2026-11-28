import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, Mock } from 'vitest';
import ProfileMenu from '../ProfileMenu';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock hooks
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: vi.fn(),
}));

// Mock appVersion
vi.mock('@/lib/appVersion', () => ({
  clearAllCachesAndReload: vi.fn(),
}));

// Mock toast
vi.mock('sonner', () => ({
  toast: {
    info: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock Supabase client
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(),
    channel: vi.fn(),
    removeChannel: vi.fn(),
  },
}));

// Mock Dropdown Menu to bypass Radix UI JSDOM constraints
vi.mock('@/components/ui/dropdown-menu', () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-menu">{children}</div>,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-trigger">{children}</div>,
  DropdownMenuContent: ({ children }: { children: React.ReactNode }) => <div data-testid="dropdown-content">{children}</div>,
  DropdownMenuItem: ({ children, onClick, className }: { children: React.ReactNode; onClick?: () => void; className?: string }) => (
    <button onClick={onClick} className={className} data-testid="dropdown-item">
      {children}
    </button>
  ),
  DropdownMenuSeparator: () => <hr data-testid="dropdown-separator" />,
}));

import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { clearAllCachesAndReload } from '@/lib/appVersion';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

describe('ProfileMenu - Robust TDD & Functional Audit Tests', () => {
  const mockUser = {
    id: 'user-uuid-123',
    email: 'testuser@example.com',
    user_metadata: {
      display_name: 'Test User',
    },
  };

  const mockSignOut = vi.fn();
  let mockEq: Mock;
  let mockSingle: Mock;
  let mockSelect: Mock;
  let mockOn: Mock;
  let mockSubscribe: Mock;

  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(useSupabaseAuth).mockReturnValue({
      user: mockUser,
      signOut: mockSignOut,
    });

    vi.mocked(useSubscription).mockReturnValue({
      isTeam: false,
    });

    mockSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    mockEq = vi.fn().mockImplementation(() => ({
      single: mockSingle,
    }));
    mockSelect = vi.fn().mockImplementation(() => ({
      eq: mockEq,
    }));

    vi.mocked(supabase.from).mockImplementation(() => ({
      select: mockSelect,
    } as unknown as ReturnType<typeof supabase.from>));

    mockSubscribe = vi.fn().mockReturnValue({ id: 'mock-channel-id' });
    mockOn = vi.fn().mockImplementation(() => ({
      subscribe: mockSubscribe,
    }));

    vi.mocked(supabase.channel).mockImplementation(() => ({
      on: mockOn,
    } as unknown as ReturnType<typeof supabase.channel>));
  });

  const renderProfileMenu = (onLogout?: () => void) => {
    return render(
      <MemoryRouter>
        <ProfileMenu onLogout={onLogout} />
      </MemoryRouter>
    );
  };

  it('renders initials avatar when no avatar URL is provided', async () => {
    renderProfileMenu();

    // Verify initials are displayed (first char of display_name = 'T')
    expect(screen.getAllByText('T')[0]).toBeInTheDocument();
    
    // Check if dropdown trigger shows initials
    const trigger = screen.getByTestId('dropdown-trigger');
    expect(trigger).toBeInTheDocument();
    expect(trigger).toHaveTextContent('T');
  });

  it('resolves avatar url from profiles table fetch if available', async () => {
    mockSingle.mockResolvedValue({
      data: { avatar_url: 'https://example.com/profile-avatar.png' },
      error: null,
    });

    renderProfileMenu();

    // Wait for async profiles select to complete
    await screen.findAllByAltText('Test User');
    const images = screen.getAllByAltText('Test User');
    expect(images[0]).toHaveAttribute('src', 'https://example.com/profile-avatar.png');
  });

  it('resolves avatar url from google oauth metadata as backup', async () => {
    vi.mocked(useSupabaseAuth).mockReturnValue({
      user: {
        ...mockUser,
        user_metadata: {
          display_name: 'Test User',
          avatar_url: 'https://example.com/google-avatar.png',
        },
      },
      signOut: mockSignOut,
    });

    renderProfileMenu();

    // Wait for async profiles select and metadata fallback resolution
    await screen.findAllByAltText('Test User');
    const images = screen.getAllByAltText('Test User');
    expect(images[0]).toHaveAttribute('src', 'https://example.com/google-avatar.png');
  });

  it('subscribes to postgres changes and updates avatar on PostgreSQL channel payload', async () => {
    let channelCallback: (payload: { new: { avatar_url?: string } }) => void = () => {};
    mockOn.mockImplementation((_event: string, _filter: unknown, callback: (payload: { new: { avatar_url?: string } }) => void) => {
      channelCallback = callback;
      return { subscribe: mockSubscribe };
    });

    renderProfileMenu();

    // Wait for initial fetchAvatar async microtask to complete and settle state
    await vi.waitFor(() => {
      // By default initial resolves to initials 'T', so no image is rendered yet
      expect(screen.getAllByText('T')[0]).toBeInTheDocument();
    });

    // Trigger Postgres update callback
    await React.act(async () => {
      channelCallback({
        new: { avatar_url: 'https://example.com/postgres-avatar.png' },
      });
    });

    // Wait for the postgres update image to render
    await screen.findAllByAltText('Test User');
    const images = screen.getAllByAltText('Test User');
    expect(images[0]).toHaveAttribute('src', 'https://example.com/postgres-avatar.png');
  });

  it('unsubscribes and removes channel on unmount', () => {
    const { unmount } = renderProfileMenu();
    unmount();
    expect(supabase.removeChannel).toHaveBeenCalledTimes(1);
  });

  it('shows team dashboard dropdown menu item conditionally when isTeam is true', () => {
    vi.mocked(useSubscription).mockReturnValue({
      isTeam: true,
    });

    renderProfileMenu();

    const teamItem = screen.getByRole('button', { name: /Team Dashboard/i });
    expect(teamItem).toBeInTheDocument();

    fireEvent.click(teamItem);
    expect(mockNavigate).toHaveBeenCalledWith('/app/team');
  });

  it('does NOT show team dashboard dropdown menu item when isTeam is false', () => {
    vi.mocked(useSubscription).mockReturnValue({
      isTeam: false,
    });

    renderProfileMenu();

    expect(screen.queryByRole('button', { name: /Team Dashboard/i })).not.toBeInTheDocument();
  });

  it('handles navigation triggers on menu items click', () => {
    renderProfileMenu();

    const items = [
      { name: /Profile Settings/i, route: '/app/profile' },
      { name: /Personal Analytics/i, route: '/app/stats' },
      { name: /Usage & Limits/i, route: '/app/usage' },
      { name: /Leaderboard/i, route: '/app/leaderboard' },
      { name: /Community/i, route: '/app/community' },
      { name: /Keyboard Shortcuts/i, route: '/app/shortcuts' },
      { name: /Interactive Demo/i, route: '/demo' },
      { name: /About Creator/i, route: '/about' },
      { name: /Satset Principles/i, route: '/satset-principles' },
      { name: /Panduan Pemula/i, route: '/beginner-guide' },
      { name: /Help Center/i, route: '/help' },
      { name: /Security/i, route: '/security' },
      { name: /Changelog/i, route: '/changelog' },
      { name: /System Status/i, route: '/status' },
      { name: /Privacy Policy/i, route: '/privacy' },
      { name: /Terms of Service/i, route: '/terms' },
    ];

    items.forEach(({ name, route }) => {
      const button = screen.getByRole('button', { name });
      expect(button).toBeInTheDocument();
      fireEvent.click(button);
      expect(mockNavigate).toHaveBeenCalledWith(route);
    });
  });

  it('handles dispatching of satset-restart-tour on Compass Compass click', () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    renderProfileMenu();

    const compassBtn = screen.getByRole('button', { name: /Mulai Tur Panduan/i });
    fireEvent.click(compassBtn);

    expect(dispatchSpy).toHaveBeenCalled();
    const eventArg = dispatchSpy.mock.calls[0][0];
    expect(eventArg.type).toBe('satset-restart-tour');
  });

  it('handles Satset Blog menu click opening in a new tab', () => {
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderProfileMenu();

    const blogBtn = screen.getByRole('button', { name: /Satset Blog/i });
    fireEvent.click(blogBtn);

    expect(openSpy).toHaveBeenCalledWith('https://satset.belajarcarabelajar.com/blog', '_blank');
  });

  it('handles PWA Force Update click calling clearAllCachesAndReload', async () => {
    renderProfileMenu();

    const updateBtn = screen.getByRole('button', { name: /Paksa Pembaruan Aplikasi/i });
    fireEvent.click(updateBtn);

    expect(toast.info).toHaveBeenCalledWith('Memperbarui aplikasi...');
    expect(clearAllCachesAndReload).toHaveBeenCalledTimes(1);
  });

  it('handles Logout callback handling and custom redirection', async () => {
    const logoutMock = vi.fn();
    mockSignOut.mockResolvedValue({});

    renderProfileMenu(logoutMock);

    const logoutBtn = screen.getByRole('button', { name: /Logout/i });
    fireEvent.click(logoutBtn);

    // The parent owns logout when onLogout is passed: it may still cancel at its confirm.
    await vi.waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
    });
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it('handles Logout navigation redirecting to auth if custom onLogout is not provided', async () => {
    mockSignOut.mockResolvedValue({});

    renderProfileMenu();

    const logoutBtn = screen.getByRole('button', { name: /Logout/i });
    fireEvent.click(logoutBtn);

    await vi.waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/auth');
      expect(toast.success).toHaveBeenCalledWith('Logged out successfully');
    });
  });

  it('handles error message toast notification if signOut throws', async () => {
    mockSignOut.mockRejectedValue(new Error('Signout error'));

    renderProfileMenu();

    const logoutBtn = screen.getByRole('button', { name: /Logout/i });
    fireEvent.click(logoutBtn);

    await vi.waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Failed to logout: Signout error');
    });
  });
});
