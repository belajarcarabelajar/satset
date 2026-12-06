import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import ForumThread from '../ForumThread';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// ─── Router ───────────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
let mockThreadId = 'thread-1';
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useParams: () => ({ threadId: mockThreadId }),
  };
});

// ─── Auth ─────────────────────────────────────────────────────────────────────
const mockUseAuth = vi.fn();
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));

// ─── Toast ────────────────────────────────────────────────────────────────────
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({ toast: mockToast }),
}));

// ─── forumApi ─────────────────────────────────────────────────────────────────
const mockIncrementThreadView = vi.fn().mockResolvedValue({});
const mockUpsertReadStatus = vi.fn().mockResolvedValue({});
const mockInsertReply = vi.fn();
vi.mock('@/api/forumApi', () => ({
  forumApi: {
    incrementThreadView: (...args: unknown[]) => mockIncrementThreadView(...args),
    upsertReadStatus: (...args: unknown[]) => mockUpsertReadStatus(...args),
    insertReply: (...args: unknown[]) => mockInsertReply(...args),
  },
}));

// ─── API client ───────────────────────────────────────────────────────────────
const mockRemoveChannel = vi.fn();
const mockSubscribe = vi.fn().mockReturnValue({});
const mockOn = vi.fn();
const mockChannel = vi.fn();

// Fluent builder for api.from()
const buildFrom = (resolvedValue: unknown) => ({
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  single: vi.fn().mockResolvedValue(resolvedValue),
  then: undefined as undefined,
});

const mockFromFn = vi.fn();

vi.mock('@/api/client', () => ({
  api: {
    channel: (...args: unknown[]) => mockChannel(...args),
    removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
    from: (...args: unknown[]) => mockFromFn(...args),
  },
}));

// ─── Child Components ─────────────────────────────────────────────────────────
vi.mock('@/components/forum/ForumBreadcrumb', () => ({
  default: () => <nav data-testid="forum-breadcrumb" />,
}));
vi.mock('@/components/forum/ForumSkeleton', () => ({
  default: ({ variant }: { variant: string }) => (
    <div data-testid={`forum-skeleton-${variant}`}>Loading skeleton...</div>
  ),
}));
vi.mock('@/components/forum/ForumCategoryBadge', () => ({
  default: ({ name }: { name: string }) => <span data-testid="category-badge">{name}</span>,
}));
// Ownership tests flip this to render the real ReplyItem, so the page and the row decide together.
let mockUseRealReplyItem = false;
vi.mock('@/components/forum/ReplyItem', async () => {
  const actual = await vi.importActual<typeof import('@/components/forum/ReplyItem')>('@/components/forum/ReplyItem');
  const RealReplyItem = actual.default;
  type Props = Parameters<typeof RealReplyItem>[0];
  return {
    default: (props: Props) => {
      if (mockUseRealReplyItem) return <RealReplyItem {...props} />;
      const { reply, onEdit, onDelete } = props;
      return (
        <div data-testid={`reply-item-${reply.id}`}>
          <span>{reply.content}</span>
          <button onClick={() => onEdit(reply.id, 'edited content')}>Edit</button>
          <button onClick={() => onDelete(reply.id)}>Delete</button>
        </div>
      );
    },
  };
});
vi.mock('@/components/forum/ReplyEditor', () => ({
  default: ({ onReplySubmitted }: { onReplySubmitted: (content: string) => Promise<void> }) => (
    <div data-testid="reply-editor">
      <button onClick={() => { onReplySubmitted('Test reply content').catch(() => {}); }}>Submit Reply</button>
    </div>
  ),
}));
vi.mock('@/components/forum/AttachmentDisplay', () => ({
  default: () => <div data-testid="attachment-display" />,
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const THREAD = {
  id: 'thread-1',
  title: 'Cara menggunakan Satset untuk belajar',
  content: 'Ini adalah isi thread yang panjang tentang cara menggunakan Satset.',
  is_pinned: false,
  is_locked: false,
  view_count: 42,
  reply_count: 3,
  created_at: new Date(Date.now() - 3600000).toISOString(),
  is_mine: false,
  category_id: 'cat-1',
  attachments: [],
  profiles: { display_name: 'Ahmad Budi', avatar_url: null },
  forum_categories: { id: 'cat-1', name: 'Diskusi Umum', slug: 'diskusi-umum', color: '#3b82f6', icon: '💬' },
};

const REPLIES = [
  {
    id: 'reply-1',
    content: 'Balasan pertama sangat membantu!',
    created_at: new Date(Date.now() - 1800000).toISOString(),
    updated_at: new Date(Date.now() - 1800000).toISOString(),
    is_mine: false,
    attachments: [],
    profiles: { display_name: 'Sari Dewi', avatar_url: null },
  },
];

const USER_MEMBER = { id: 'user-99', email: 'user@test.com' };
const USER_ADMIN = { id: 'user-admin', email: 'admin@test.com' };

const renderPage = () => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/app/community/forum/t/thread-1']}>
        <ForumThread />
      </MemoryRouter>
    </HelmetProvider>
  );
};

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ForumThread', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockThreadId = 'thread-1';

    // Default: regular member
    mockUseAuth.mockReturnValue({ user: USER_MEMBER });

    // Channel mock: returns fluent chain
    mockOn.mockReturnThis();
    mockSubscribe.mockReturnValue({});
    mockChannel.mockReturnValue({
      on: mockOn,
      subscribe: mockSubscribe,
    });

    // Default api.from chains
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          update: vi.fn().mockReturnThis(),
          delete: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: THREAD, error: null }),
        };
      }
      if (table === 'forum_replies') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: REPLIES, error: null }),
          update: vi.fn().mockReturnThis(),
          delete: vi.fn().mockReturnThis(),
        };
      }
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { forum_role: 'member', display_name: 'Ahmad Budi', avatar_url: null }, error: null }),
        };
      }
      return buildFrom({ data: null, error: null });
    });
  });

  describe('reply ownership', () => {
    const serveReplies = (replies: typeof REPLIES) => {
      const base = mockFromFn.getMockImplementation();
      mockFromFn.mockImplementation((table: string) => {
        if (table === 'forum_replies') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({ data: replies, error: null }),
            update: vi.fn().mockReturnThis(),
            delete: vi.fn().mockReturnThis(),
          };
        }
        return base?.(table);
      });
    };

    beforeEach(() => {
      mockUseRealReplyItem = true;
    });
    afterEach(() => {
      mockUseRealReplyItem = false;
    });

    it('renders owner controls on a reply the server marks is_mine', async () => {
      serveReplies([{ ...REPLIES[0], is_mine: true }]);
      renderPage();

      await waitFor(() => {
        expect(screen.getByText('Balasan pertama sangat membantu!')).toBeInTheDocument();
      });
      expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hapus' })).toBeInTheDocument();
    });

    it('renders no owner controls for a member on a reply that is not mine', async () => {
      serveReplies([{ ...REPLIES[0], is_mine: false }]);
      renderPage();

      await waitFor(() => {
        expect(screen.getByText('Balasan pertama sangat membantu!')).toBeInTheDocument();
      });
      expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Hapus' })).not.toBeInTheDocument();
    });
  });

  // ── Loading state ────────────────────────────────────────────────────────
  it('shows loading skeleton while fetching thread', async () => {
    // Delay resolution to catch loading state
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue(new Promise(() => {})), // never resolves
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();
    expect(screen.getByTestId('forum-skeleton-thread')).toBeInTheDocument();
  });

  // ── Thread renders ───────────────────────────────────────────────────────
  it('renders thread title and content after loading', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Cara menggunakan Satset untuk belajar')).toBeInTheDocument();
    });
    expect(screen.getByText(/Ini adalah isi thread/)).toBeInTheDocument();
    expect(screen.getByTestId('category-badge')).toHaveTextContent('Diskusi Umum');
    expect(screen.getByTestId('forum-breadcrumb')).toBeInTheDocument();
  });

  it('displays view count and reply count', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('42')).toBeInTheDocument();
    });
  });

  it('renders replies list', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('reply-item-reply-1')).toBeInTheDocument();
    });
    expect(screen.getByText('Balasan pertama sangat membantu!')).toBeInTheDocument();
  });

  it('shows empty replies state when no replies', async () => {
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: THREAD, error: null }),
        };
      }
      if (table === 'forum_replies') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
          update: vi.fn().mockReturnThis(),
          delete: vi.fn().mockReturnThis(),
        };
      }
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { forum_role: 'member', display_name: 'Ahmad Budi', avatar_url: null }, error: null }),
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Belum ada balasan/)).toBeInTheDocument();
    });
  });

  // ── 404 state ────────────────────────────────────────────────────────────
  it('shows not-found state when thread fetch errors', async () => {
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: { message: 'Not found' } }),
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Thread Tidak Ditemukan')).toBeInTheDocument();
    });
  });

  it('navigates back to forum from 404 state', async () => {
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: { message: 'Not found' } }),
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Thread Tidak Ditemukan')).toBeInTheDocument();
    });

    fireEvent.click(screen.getAllByRole('button', { name: /Kembali ke Forum/ }).at(-1)!);
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum');
  });

  // ── Back navigation ──────────────────────────────────────────────────────
  it('navigates back when Kembali button is clicked', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Cara menggunakan Satset untuk belajar')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Kembali/ }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  // ── View count increment ─────────────────────────────────────────────────
  it('increments view count on first visit (session-based)', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Cara menggunakan Satset untuk belajar')).toBeInTheDocument();
    });

    expect(mockIncrementThreadView).toHaveBeenCalledWith('thread-1');
  });

  it('does NOT increment view count on second render (session guard)', async () => {
    sessionStorage.setItem('forum_viewed_thread-1', 'true');

    renderPage();

    await waitFor(() => {
      expect(screen.getByText('Cara menggunakan Satset untuk belajar')).toBeInTheDocument();
    });

    expect(mockIncrementThreadView).not.toHaveBeenCalled();
  });

  // ── Auth gate ────────────────────────────────────────────────────────────
  it('shows login CTA when user is not authenticated', async () => {
    mockUseAuth.mockReturnValue({ user: null });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Login untuk membalas thread ini/)).toBeInTheDocument();
    });

    const loginBtn = screen.getByRole('button', { name: /Login \/ Daftar/ });
    fireEvent.click(loginBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/auth');
  });

  it('shows ReplyEditor when user is authenticated and thread is open', async () => {
    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('reply-editor')).toBeInTheDocument();
    });
  });

  // ── Locked thread ────────────────────────────────────────────────────────
  it('shows locked notice instead of ReplyEditor when thread is locked', async () => {
    const lockedThread = { ...THREAD, is_locked: true };

    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: lockedThread, error: null }),
        };
      }
      if (table === 'forum_replies') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: REPLIES, error: null }),
        };
      }
      if (table === 'profiles') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: { forum_role: 'member', display_name: 'Ahmad', avatar_url: null }, error: null }),
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(screen.getByText(/Thread ini dikunci/)).toBeInTheDocument();
    });
    expect(screen.queryByTestId('reply-editor')).not.toBeInTheDocument();
  });

  // ── Reply submission ─────────────────────────────────────────────────────
  it('calls forumApi.insertReply on reply submit and shows success toast', async () => {
    mockInsertReply.mockResolvedValue({ error: null });

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('reply-editor')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Submit Reply'));

    await waitFor(() => {
      expect(mockInsertReply).toHaveBeenCalledWith(
        'thread-1',
        USER_MEMBER.id,
        'Test reply content',
        []
      );
    });

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Balasan terkirim' })
      );
    });
  });

  it('shows error toast when reply submission fails', async () => {
    mockInsertReply.mockResolvedValue({ error: { message: 'DB error' } });

    renderPage();

    await waitFor(() => {
      expect(screen.getByTestId('reply-editor')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText('Submit Reply'));

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal mengirim balasan', variant: 'destructive' })
      );
    });
  });

  // ── Moderator actions ────────────────────────────────────────────────────
  describe('moderator actions', () => {
    beforeEach(() => {
      mockUseAuth.mockReturnValue({ user: USER_ADMIN });

      mockFromFn.mockImplementation((table: string) => {
        if (table === 'forum_threads') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            update: vi.fn().mockReturnThis(),
            delete: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: THREAD, error: null }),
          };
        }
        if (table === 'forum_replies') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({ data: REPLIES, error: null }),
            update: vi.fn().mockReturnThis(),
            delete: vi.fn().mockReturnThis(),
          };
        }
        if (table === 'profiles') {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            single: vi.fn().mockResolvedValue({ data: { forum_role: 'admin', display_name: 'Admin User', avatar_url: null }, error: null }),
          };
        }
        return buildFrom({ data: null, error: null });
      });
    });

    it('renders Pin, Lock, and Delete buttons for admin', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByText('Cara menggunakan Satset untuk belajar')).toBeInTheDocument();
      });

      // Pin button
      expect(screen.getByRole('button', { name: /Pin/i })).toBeInTheDocument();
      // Lock button
      expect(screen.getByRole('button', { name: /Kunci Thread|Kunci/i })).toBeInTheDocument();
      // Delete button
      expect(screen.getByRole('button', { name: /Hapus Thread|Hapus/i })).toBeInTheDocument();
    });

    it('opens delete confirmation dialog when Hapus is clicked', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Hapus Thread|Hapus/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole('button', { name: /Hapus/i })[0]);

      await waitFor(() => {
        expect(screen.getByText('Hapus Thread?')).toBeInTheDocument();
      });
    });

    it('cancels delete dialog when Batal is clicked', async () => {
      renderPage();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /Hapus/i })).toBeInTheDocument();
      });

      fireEvent.click(screen.getAllByRole('button', { name: /Hapus/i })[0]);
      await waitFor(() => expect(screen.getByText('Hapus Thread?')).toBeInTheDocument());

      fireEvent.click(screen.getByRole('button', { name: /Batal/ }));

      await waitFor(() => {
        expect(screen.queryByText('Hapus Thread?')).not.toBeInTheDocument();
      });
    });
  });

  // ── Realtime subscription lifecycle ──────────────────────────────────────
  it('subscribes to realtime channel on mount and removes on unmount', async () => {
    const { unmount } = renderPage();

    await waitFor(() => {
      expect(mockChannel).toHaveBeenCalledWith('thread-thread-1');
    });
    expect(mockSubscribe).toHaveBeenCalled();

    unmount();
    expect(mockRemoveChannel).toHaveBeenCalled();
  });

  // ── SEO ──────────────────────────────────────────────────────────────────
  it('sets page title to thread title after load', async () => {
    renderPage();

    await waitFor(() => {
      expect(document.title).toContain('Cara menggunakan Satset untuk belajar');
    });
  });

  it('sets 404 page title when thread not found', async () => {
    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          single: vi.fn().mockResolvedValue({ data: null, error: { message: 'Not found' } }),
        };
      }
      return buildFrom({ data: null, error: null });
    });

    renderPage();

    await waitFor(() => {
      expect(document.title).toContain('Thread Tidak Ditemukan');
    });
  });

  // ── Stale responses ──────────────────────────────────────────────────────
  it('keeps the newer thread when the older thread response arrives late', async () => {
    const THREAD_A = { ...THREAD, id: 'thread-a', title: 'Thread lama A' };
    const THREAD_B = { ...THREAD, id: 'thread-b', title: 'Thread baru B' };
    let resolveA: (value: unknown) => void = () => {};
    const pendingA = new Promise((resolve) => { resolveA = resolve; });

    mockFromFn.mockImplementation((table: string) => {
      if (table === 'forum_threads') {
        let id = '';
        const chain = {
          select: vi.fn(() => chain),
          eq: vi.fn((_col: string, value: string) => { id = value; return chain; }),
          single: vi.fn(() => (id === 'thread-a' ? pendingA : Promise.resolve({ data: THREAD_B, error: null }))),
        };
        return chain;
      }
      if (table === 'forum_replies') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          order: vi.fn().mockResolvedValue({ data: [], error: null }),
        };
      }
      return buildFrom({ data: { forum_role: 'member' }, error: null });
    });

    mockThreadId = 'thread-a';
    const { rerender } = renderPage();

    mockThreadId = 'thread-b';
    rerender(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/community/forum/t/thread-b']}>
          <ForumThread />
        </MemoryRouter>
      </HelmetProvider>
    );
    await waitFor(() => {
      expect(screen.getByText('Thread baru B')).toBeInTheDocument();
    });

    resolveA({ data: THREAD_A, error: null });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.queryByText('Thread lama A')).not.toBeInTheDocument();
    expect(screen.getByText('Thread baru B')).toBeInTheDocument();
  });
});
