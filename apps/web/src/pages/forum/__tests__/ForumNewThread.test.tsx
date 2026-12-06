import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import ForumNewThread from '../ForumNewThread';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// ─── Router ───────────────────────────────────────────────────────────────────
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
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

// ─── API client ───────────────────────────────────────────────────────────────
const mockApiFrom = vi.fn();

vi.mock('@/api/client', () => ({
  api: {
    from: (...args: unknown[]) => mockApiFrom(...args),
  },
}));

// ─── AttachmentUploader ───────────────────────────────────────────────────────
const mockUploaderProps = vi.fn();
vi.mock('@/components/forum/AttachmentUploader', () => ({
  default: (props: { onAttachmentsChange: (a: unknown[]) => void }) => {
    mockUploaderProps(props);
    return (
      <div
        data-testid="attachment-uploader"
        onClick={() => props.onAttachmentsChange([])}
      />
    );
  },
}));

// ─── Fixtures ─────────────────────────────────────────────────────────────────
const CATEGORIES = [
  {
    id: 'cat-1',
    name: 'Pengumuman',
    slug: 'pengumuman',
    icon: '📢',
    is_restricted: true,
  },
  {
    id: 'cat-2',
    name: 'Diskusi Umum',
    slug: 'diskusi-umum',
    icon: '💬',
    is_restricted: false,
  },
];

// Chain mock builder (returns Promise-like object)
function buildChain(resolveWith: unknown, isError = false) {
  const chain: Record<string, unknown> = {};
  const result = isError
    ? Promise.resolve({ data: null, error: resolveWith })
    : Promise.resolve({ data: resolveWith, error: null });

  chain.select = vi.fn().mockReturnValue(chain);
  chain.eq = vi.fn().mockReturnValue(chain);
  chain.single = vi.fn().mockReturnValue(result);
  chain.order = vi.fn().mockReturnValue(chain);
  chain.insert = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockReturnValue(result),
    }),
  });
  // Make chain thenable so awaiting works when .single() is omitted
  (chain as unknown as Promise<unknown>).then = (resolve: (v: unknown) => unknown) => result.then(resolve);
  return chain;
}

function renderForumNewThread() {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/app/community/forum/new']}>
        <ForumNewThread />
      </MemoryRouter>
    </HelmetProvider>
  );
}

// ─── Tests ────────────────────────────────────────────────────────────────────
describe('ForumNewThread Page — TDD Test Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default: authenticated user
    mockUseAuth.mockReturnValue({
      user: { id: 'user-1', email: 'user@example.com' },
    });

    // Profile fetch → member role
    const profileChain = buildChain({ forum_role: 'member' });
    // Categories fetch → full list
    const categoriesChain = {
      ...buildChain(CATEGORIES),
      order: vi.fn().mockReturnValue(Promise.resolve({ data: CATEGORIES, error: null })),
    };

    mockApiFrom.mockImplementation((table: string) => {
      if (table === 'profiles') return profileChain;
      if (table === 'forum_categories') return categoriesChain;
      if (table === 'forum_threads') {
        const insertResult = {
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({ data: { id: 'new-thread-id' }, error: null }),
          }),
        };
        return {
          select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockResolvedValue({ data: null, error: null }) }) }),
          insert: vi.fn().mockReturnValue(insertResult),
        };
      }
      return buildChain([]);
    });
  });

  it('should return null immediately when user is not authenticated', () => {
    mockUseAuth.mockReturnValue({ user: null });
    renderForumNewThread();
    // Loading spinner shown; null guard fires before loading resolves
    // The component returns null when user is null
    // We confirm no form elements are rendered
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('should render loading spinner while fetching categories', () => {
    // Keep profile query pending
    const pendingChain = {
      select: vi.fn().mockReturnValue({ eq: vi.fn().mockReturnValue({ single: vi.fn().mockReturnValue(new Promise(() => {})) }) }),
    };
    mockApiFrom.mockReturnValue(pendingChain);

    renderForumNewThread();
    // During loading, the spinner element should be present (Loader2)
    // Loading state renders a full-screen centered div with spinner
    const container = document.body;
    expect(container.querySelector('[class*="animate-spin"]')).toBeTruthy();
  });

  it('should render the thread creation form after loading', async () => {
    renderForumNewThread();

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /Buat Thread Baru/i })).toBeInTheDocument();
    });

    expect(screen.getByLabelText(/Kategori/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Judul/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Konten/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Buat Thread/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Batal/i })).toBeInTheDocument();
  });

  it('should render Helmet title and meta for the new thread page', async () => {
    renderForumNewThread();

    await waitFor(() => {
      expect(document.title).toBe('Buat Thread Baru — Satset Notetaking');
    });
  });

  it('should populate category select with unrestricted categories for regular member', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByLabelText(/Kategori/i));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    // Restricted "Pengumuman" should be filtered out for a 'member'
    const options = Array.from(select.options).map((o) => o.text);
    expect(options).toContain('💬 Diskusi Umum');
    expect(options).not.toContain('📢 Pengumuman');
  });

  it('should populate all categories (including restricted) for admin role', async () => {
    const adminProfileChain = buildChain({ forum_role: 'admin' });
    const categoriesResult = Promise.resolve({ data: CATEGORIES, error: null });
    const categoriesChain = {
      select: vi.fn().mockReturnValue({ order: vi.fn().mockReturnValue(categoriesResult) }),
    };

    mockApiFrom.mockImplementation((table: string) => {
      if (table === 'profiles') return adminProfileChain;
      if (table === 'forum_categories') return categoriesChain;
      return buildChain([]);
    });

    renderForumNewThread();

    await waitFor(() => screen.getByLabelText(/Kategori/i));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    const options = Array.from(select.options).map((o) => o.text);
    expect(options).toContain('📢 Pengumuman');
    expect(options).toContain('💬 Diskusi Umum');
  });

  it('should show validation error when submitting without selecting a category', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));

    // Fill title and content but leave category empty
    fireEvent.change(screen.getByLabelText(/Judul/i), {
      target: { value: 'Judul yang cukup panjang' },
    });
    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Konten yang sangat panjang lebih dari dua puluh karakter' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => {
      expect(screen.getByText('Pilih kategori untuk thread Anda')).toBeInTheDocument();
    });
  });

  it('should show validation error when title is shorter than 5 characters', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText(/Judul/i), { target: { value: 'Hi' } });
    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Konten yang lebih dari dua puluh karakter panjangnya' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => {
      expect(screen.getByText('Judul minimal 5 karakter')).toBeInTheDocument();
    });
  });

  it('should show validation error when content is shorter than 20 characters', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText(/Judul/i), { target: { value: 'Judul yang valid' } });
    fireEvent.change(screen.getByLabelText(/Konten/i), { target: { value: 'Terlalu pendek' } });

    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => {
      expect(screen.getByText('Konten minimal 20 karakter')).toBeInTheDocument();
    });
  });

  it('should show character count in the content field', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByLabelText(/Konten/i));

    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Hello World' },
    });

    expect(screen.getByText(/11 karakter/i)).toBeInTheDocument();
  });

  it('should navigate to new thread page after successful submission', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText(/Judul/i), {
      target: { value: 'Judul thread yang valid cukup panjang' },
    });
    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Konten yang sangat panjang lebih dari dua puluh karakter isi thread ini' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Thread dibuat!' })
      );
    });

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/t/new-thread-id');
  });

  it('creates the thread without sending a user id (the server sets the owner)', async () => {
    const insert = vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: { id: 'new-thread-id' }, error: null }),
      }),
    });
    const base = mockApiFrom.getMockImplementation();
    mockApiFrom.mockImplementation((table: string) =>
      table === 'forum_threads' ? { insert } : base?.(table),
    );
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));
    fireEvent.change(screen.getByLabelText(/Kategori/i), { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText(/Judul/i), {
      target: { value: 'Judul thread yang valid cukup panjang' },
    });
    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Konten yang sangat panjang lebih dari dua puluh karakter isi thread ini' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => expect(insert).toHaveBeenCalledTimes(1));
    const payload = insert.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('user_id');
    expect(payload).toMatchObject({ category_id: 'cat-2', title: 'Judul thread yang valid cukup panjang' });
  });

  it('does not pass a user id to the attachment uploader', async () => {
    renderForumNewThread();

    await waitFor(() => expect(mockUploaderProps).toHaveBeenCalled());
    for (const [props] of mockUploaderProps.mock.calls) {
      expect(props).not.toHaveProperty('userId');
    }
  });

  it('should show error toast when thread creation fails', async () => {
    const insertChain = {
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: null, error: new Error('DB error') }),
      }),
    };

    mockApiFrom.mockImplementation((table: string) => {
      if (table === 'profiles') return buildChain({ forum_role: 'member' });
      if (table === 'forum_categories') {
        return {
          select: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: CATEGORIES.filter(c => !c.is_restricted), error: null }),
          }),
        };
      }
      if (table === 'forum_threads') {
        return { insert: vi.fn().mockReturnValue(insertChain) };
      }
      return buildChain([]);
    });

    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Buat Thread/i }));

    const select = screen.getByLabelText(/Kategori/i) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'cat-2' } });
    fireEvent.change(screen.getByLabelText(/Judul/i), {
      target: { value: 'Judul yang valid dan panjang' },
    });
    fireEvent.change(screen.getByLabelText(/Konten/i), {
      target: { value: 'Konten yang sangat panjang dan lebih dari 20 karakter' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Buat Thread/i }));

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Gagal membuat thread', variant: 'destructive' })
      );
    });
  });

  it('should navigate back when Batal is clicked', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Batal/i }));
    fireEvent.click(screen.getByRole('button', { name: /Batal/i }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should navigate back when the ArrowLeft back button is clicked', async () => {
    renderForumNewThread();

    await waitFor(() => screen.getByRole('button', { name: /Kembali/i }));
    fireEvent.click(screen.getByRole('button', { name: /Kembali/i }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });
});
