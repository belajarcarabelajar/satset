import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Notifications from '../Notifications';
import { MemoryRouter } from 'react-router';
import * as authHook from '@/hooks/useSupabaseAuth';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Mock the auth hook
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

// Mock the toast hook
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

// Setup chainable mock for Supabase
let dbResolveValue: { data: unknown; error: unknown } = { data: [], error: null };
const mockDbCall = vi.fn().mockImplementation(() => Promise.resolve(dbResolveValue));

const mockChain = {
  select: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(),
  delete: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  in: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn().mockReturnThis(),
  then: (onfulfilled?: (value: unknown) => unknown) => mockDbCall().then(onfulfilled),
};

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => mockChain),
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

// Avoid IntersectionObserver errors in tests
window.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})) as unknown as typeof IntersectionObserver;

// Helper to create mock notifications
const createMockNotification = (overrides = {}) => ({
  id: 'notif-1',
  user_id: 'user-123',
  title: 'Test Title',
  body: 'Test Body',
  type: 'forum_reply',
  is_read: false,
  created_at: new Date().toISOString(),
  reference_type: 'reply',
  reference_id: 'thread-456',
  ...overrides,
});

describe('Notifications Page - Comprehensive Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    dbResolveValue = { data: [], error: null };

    // Default auth state (Authenticated)
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com', user_metadata: {} },
      isLoading: false,
      session: { user: { id: 'user-123' } },
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const renderNotifications = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <Notifications />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should redirect unauthenticated users back to /auth', () => {
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: null,
      isLoading: false,
      session: null,
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);

    renderNotifications();
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('should render empty state when there are no notifications', async () => {
    dbResolveValue = { data: [], error: null };
    renderNotifications();

    // Verify loading spinner first, then verify empty state
    await waitFor(() => {
      expect(screen.getByText('Belum ada notifikasi')).toBeInTheDocument();
      expect(
        screen.getByText('Notifikasi akan muncul saat ada aktivitas baru di thread forum Anda.')
      ).toBeInTheDocument();
    });
  });

  it('should render loading state initially and then loaded notifications', async () => {
    const mockNotif = createMockNotification();
    dbResolveValue = { data: [mockNotif], error: null };

    const { container } = renderNotifications();

    // Spinner is shown
    expect(container.querySelector('.animate-spin')).toBeInTheDocument();

    // Loaded state
    await waitFor(() => {
      expect(screen.getByText('Test Title')).toBeInTheDocument();
      expect(screen.getByText('Test Body')).toBeInTheDocument();
      expect(container.querySelector('.animate-spin')).not.toBeInTheDocument();
    });
  });

  it('should optimistically mark a single notification as read and sync with database', async () => {
    const mockNotif = createMockNotification({ is_read: false });
    dbResolveValue = { data: [mockNotif], error: null };

    renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Test Title')).toBeInTheDocument();
    });

    const notifItem = screen.getByRole('button', { name: /belum dibaca/i });
    expect(notifItem).toBeInTheDocument();

    // Click to mark as read
    fireEvent.click(notifItem);

    // Verify optimistic UI update (aria-label changes and 'Belum dibaca' is gone)
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /belum dibaca/i })).not.toBeInTheDocument();
      expect(mockChain.update).toHaveBeenCalledWith({ is_read: true });
      expect(mockChain.eq).toHaveBeenCalledWith('id', 'notif-1');
      expect(mockChain.eq).toHaveBeenCalledWith('user_id', 'user-123');
    });
  });

  it('should optimistically mark all notifications as read', async () => {
    const mockNotif1 = createMockNotification({ id: 'notif-1', is_read: false });
    const mockNotif2 = createMockNotification({ id: 'notif-2', is_read: false });
    dbResolveValue = { data: [mockNotif1, mockNotif2], error: null };

    renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Tandai Semua Dibaca')).toBeInTheDocument();
    });

    const markAllBtn = screen.getByRole('button', { name: /tandai semua dibaca/i });
    fireEvent.click(markAllBtn);

    // Verify optimistic UI update
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /tandai semua dibaca/i })).not.toBeInTheDocument();
      expect(mockChain.update).toHaveBeenCalledWith({ is_read: true });
      expect(mockChain.eq).toHaveBeenCalledWith('user_id', 'user-123');
      expect(mockChain.eq).toHaveBeenCalledWith('is_read', false);
    });
  });

  it('should optimistically dismiss/delete a notification', async () => {
    const mockNotif = createMockNotification();
    dbResolveValue = { data: [mockNotif], error: null };

    renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Test Title')).toBeInTheDocument();
    });

    const dismissBtn = screen.getByRole('button', { name: /hapus notifikasi/i });
    fireEvent.click(dismissBtn);

    // Optimistically removed
    await waitFor(() => {
      expect(screen.queryByText('Test Title')).not.toBeInTheDocument();
      expect(mockChain.delete).toHaveBeenCalled();
      expect(mockChain.eq).toHaveBeenCalledWith('id', 'notif-1');
      expect(mockChain.eq).toHaveBeenCalledWith('user_id', 'user-123');
    });
  });

  it('should navigate to correct page when a notification is clicked based on its type', async () => {
    const replyNotif = createMockNotification({
      type: 'forum_reply',
      reference_type: 'reply',
      reference_id: 'thread-456',
    });
    dbResolveValue = { data: [replyNotif], error: null };

    const { unmount } = renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Test Title')).toBeInTheDocument();
    });

    const notifItem = screen.getByText('Test Title').closest('[role="button"]')!;
    fireEvent.click(notifItem);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/t/thread-456');
    });

    // Unmount and test achievement type
    unmount();
    vi.clearAllMocks();

    const achievementNotif = createMockNotification({
      type: 'achievement',
      reference_type: 'achievement',
      reference_id: 'ach-789',
    });
    dbResolveValue = { data: [achievementNotif], error: null };

    renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Test Title')).toBeInTheDocument();
    });

    const notifItem2 = screen.getByText('Test Title').closest('[role="button"]')!;
    fireEvent.click(notifItem2);

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/app/leaderboard');
    });
  });

  it('should support pagination and Load More correctly', async () => {
    // Generate exactly 20 notifications to set hasMore=true
    const mockNotifications = Array.from({ length: 20 }, (_, i) =>
      createMockNotification({ id: `notif-${i}`, title: `Notification ${i}` })
    );

    dbResolveValue = { data: mockNotifications, error: null };

    renderNotifications();

    await waitFor(() => {
      expect(screen.getByText('Notification 0')).toBeInTheDocument();
      expect(screen.getByText('Muat Lebih Banyak')).toBeInTheDocument();
    });

    // Mock next batch load
    const nextNotif = createMockNotification({ id: 'notif-20', title: 'Notification 20' });
    dbResolveValue = { data: [nextNotif], error: null };

    const loadMoreBtn = screen.getByRole('button', { name: /muat lebih banyak/i });
    fireEvent.click(loadMoreBtn);

    await waitFor(() => {
      expect(screen.getByText('Notification 20')).toBeInTheDocument();
      expect(mockChain.range).toHaveBeenCalledWith(20, 39);
    });
  });

  it('marks as read only the unread notifications shown on screen', async () => {
    dbResolveValue = {
      data: [
        createMockNotification({ id: 'notif-1', is_read: false }),
        createMockNotification({ id: 'notif-2', is_read: true }),
        createMockNotification({ id: 'notif-3', is_read: false }),
      ],
      error: null,
    };

    renderNotifications();

    const markAllBtn = await screen.findByRole('button', { name: /tandai semua dibaca/i });
    fireEvent.click(markAllBtn);

    await waitFor(() => {
      expect(mockChain.update).toHaveBeenCalledWith({ is_read: true });
      expect(mockChain.in).toHaveBeenCalledWith('id', ['notif-1', 'notif-3']);
      expect(mockChain.eq).toHaveBeenCalledWith('user_id', 'user-123');
    });
  });

  it('loads the next page from a smaller offset after a dismiss and skips rows already shown', async () => {
    const firstPage = Array.from({ length: 20 }, (_, i) =>
      createMockNotification({ id: `notif-${i}`, title: `Notification ${i}` })
    );
    dbResolveValue = { data: firstPage, error: null };

    renderNotifications();

    await screen.findByText('Muat Lebih Banyak');

    const dismissButtons = screen.getAllByRole('button', { name: /hapus notifikasi/i });
    fireEvent.click(dismissButtons[0]);

    await waitFor(() => {
      expect(screen.queryByText('Notification 0')).not.toBeInTheDocument();
    });

    dbResolveValue = {
      data: [
        createMockNotification({ id: 'notif-19', title: 'Notification 19' }),
        createMockNotification({ id: 'notif-20', title: 'Notification 20' }),
      ],
      error: null,
    };
    fireEvent.click(screen.getByRole('button', { name: /muat lebih banyak/i }));

    await screen.findByText('Notification 20');
    expect(mockChain.range).toHaveBeenLastCalledWith(19, 38);
    expect(screen.getAllByText('Notification 19')).toHaveLength(1);
  });

  it('should configure Helmet SEO and title tags correctly', async () => {
    renderNotifications();

    await vi.waitFor(() => {
      expect(document.title).toBe('Notifikasi — Satset');
    });
  });
});
