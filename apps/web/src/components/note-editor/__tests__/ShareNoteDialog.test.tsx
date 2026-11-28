import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { ShareNoteDialog } from '../ShareNoteDialog';
import { sharedNoteApi } from '@/api/sharedNoteApi';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

expect.extend(matchers);

// Mock sharedNoteApi
vi.mock('@/api/sharedNoteApi', () => ({
  sharedNoteApi: {
    getMySharedLink: vi.fn(),
  },
}));

// Mock toast
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

// Mock Supabase client query builder
const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockUpsert = vi.fn();
const mockDelete = vi.fn();
const mockFrom = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      getUser: vi.fn(),
    },
    from: (table: string) => mockFrom(table),
  },
}));

describe('ShareNoteDialog Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock clipboard API
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: vi.fn().mockResolvedValue(undefined),
      },
      writable: true,
      configurable: true,
    });

    // Default mock behavior for Supabase client
    vi.mocked(supabase.auth.getUser).mockResolvedValue({
      data: { user: { id: 'user-123' } },
    } as unknown as Awaited<ReturnType<typeof supabase.auth.getUser>>);

    mockFrom.mockImplementation((table: string) => {
      if (table === 'team_members') {
        return {
          select: mockSelect.mockReturnValue({
            eq: mockEq.mockResolvedValue({
              data: [
                {
                  team_id: 'team-1',
                  teams: { id: 'team-1', name: 'Alpha Team' },
                },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'shared_notes') {
        return {
          upsert: mockUpsert.mockResolvedValue({ error: null }),
          delete: mockDelete.mockReturnValue({
            eq: vi.fn().mockReturnValue({
              select: vi.fn().mockResolvedValue({
                data: [{ note_id: 'note-1' }],
                error: null,
              }),
            }),
          }),
        };
      }
      return {};
    });
  });

  it('should render checking loader when opened and checking existing link', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockReturnValue(new Promise(() => {})); // Hangs

    render(
      <ShareNoteDialog
        isOpen={true}
        onOpenChange={vi.fn()}
        noteId="note-1"
        noteTitle="Test Title"
        noteContent="Test Content"
      />
    );

    expect(screen.getByText(/checking for existing link\.\.\./i)).toBeInTheDocument();
  });

  it('should show "No active link" screen if no shared link exists', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockResolvedValue({
      data: [],
      error: null,
    } as unknown as Awaited<ReturnType<typeof sharedNoteApi.getMySharedLink>>);

    render(
      <ShareNoteDialog
        isOpen={true}
        onOpenChange={vi.fn()}
        noteId="note-1"
        noteTitle="Test Title"
        noteContent="Test Content"
      />
    );

    await waitFor(() => {
      expect(screen.queryByText(/checking for existing link\.\.\./i)).not.toBeInTheDocument();
    });

    expect(screen.getByText(/generate a secure, encrypted link/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate secure link/i })).toBeInTheDocument();
  });

  it('should explain that an existing link cannot be copied again because its key is not stored', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockResolvedValue({
      data: [
        {
          token: 'token-abc',
          expires_at: null,
          created_at: new Date().toISOString(),
          visibility: 'public',
          team_id: null,
        },
      ],
      error: null,
    } as unknown as Awaited<ReturnType<typeof sharedNoteApi.getMySharedLink>>);

    render(
      <ShareNoteDialog
        isOpen={true}
        onOpenChange={vi.fn()}
        noteId="note-1"
        noteTitle="Test Title"
        noteContent="Test Content"
      />
    );

    await waitFor(() => {
      expect(screen.queryByText(/checking for existing link\.\.\./i)).not.toBeInTheDocument();
    });

    expect(screen.getByText(/kunci link ini hanya ditampilkan saat link dibuat/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Copy link')).not.toBeInTheDocument();
  });

  it('should put a fresh key in the #k= fragment and never send key_hex', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockResolvedValue({
      data: [],
      error: null,
    } as unknown as Awaited<ReturnType<typeof sharedNoteApi.getMySharedLink>>);

    render(
      <ShareNoteDialog isOpen={true} onOpenChange={vi.fn()} noteId="note-1" noteTitle="Test Title" noteContent="Test Content" />
    );

    await waitFor(() => {
      expect(screen.queryByText(/checking for existing link\.\.\./i)).not.toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /generate secure link/i }));

    const input = (await screen.findByRole('textbox')) as HTMLInputElement;
    const sent = mockUpsert.mock.calls[0][0] as Record<string, unknown>;
    expect(sent).not.toHaveProperty('key_hex');
    expect(sent.encrypted_content).not.toContain('Test Content');
    // A 256-bit key is 43 base64url characters without padding.
    expect(input.value).toMatch(new RegExp(`/s/${String(sent.token)}#k=[A-Za-z0-9_-]{43}$`));

    fireEvent.click(screen.getByTitle('Copy link'));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith(input.value);
  });

  it('should successfully generate a new shared note link', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockResolvedValue({
      data: [],
      error: null,
    } as unknown as Awaited<ReturnType<typeof sharedNoteApi.getMySharedLink>>);

    render(
      <ShareNoteDialog
        isOpen={true}
        onOpenChange={vi.fn()}
        noteId="note-1"
        noteTitle="Test Title"
        noteContent="Test Content"
      />
    );

    await waitFor(() => {
      expect(screen.queryByText(/checking for existing link\.\.\./i)).not.toBeInTheDocument();
    });

    const generateBtn = screen.getByRole('button', { name: /generate secure link/i });
    fireEvent.click(generateBtn);

    await waitFor(() => {
      expect(mockUpsert).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Link generated successfully!');
    });
  });

  it('should support revoking an existing shared link', async () => {
    vi.mocked(sharedNoteApi.getMySharedLink).mockResolvedValue({
      data: [
        {
          token: 'token-abc',
          expires_at: null,
          created_at: new Date().toISOString(),
          visibility: 'public',
          team_id: null,
        },
      ],
      error: null,
    } as unknown as Awaited<ReturnType<typeof sharedNoteApi.getMySharedLink>>);

    render(
      <ShareNoteDialog
        isOpen={true}
        onOpenChange={vi.fn()}
        noteId="note-1"
        noteTitle="Test Title"
        noteContent="Test Content"
      />
    );

    await waitFor(() => {
      expect(screen.queryByText(/checking for existing link\.\.\./i)).not.toBeInTheDocument();
    });

    const deleteBtn = screen.getByRole('button', { name: /revoke/i });
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      expect(mockDelete).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith('Link revoked successfully!');
    });
  });
});
