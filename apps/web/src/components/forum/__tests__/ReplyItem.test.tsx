import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReplyItem from '../ReplyItem';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

vi.mock('@/lib/utils', async () => {
  const actual = await vi.importActual('@/lib/utils');
  return {
    ...actual,
    formatRelativeTime: (date: string) => `mocked relative time for ${date}`,
  };
});

describe('ReplyItem Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseReply = {
    id: 'reply-1',
    content: 'This is a test reply',
    created_at: '2026-05-22T10:00:00Z',
    updated_at: '2026-05-22T10:00:00Z',
    is_mine: false,
    profiles: {
      display_name: 'Alice Cooper',
      avatar_url: '/alice.png',
    },
  };

  const defaultProps = {
    reply: baseReply,
    userForumRole: 'member',
    onEdit: vi.fn(),
    onDelete: vi.fn(),
  };

  const renderComponent = (props = {}) => {
    return render(<ReplyItem {...defaultProps} {...props} />);
  };

  it('renders reply details correctly', () => {
    renderComponent();

    expect(screen.getByText('Alice Cooper')).toBeInTheDocument();
    expect(screen.getByText('This is a test reply')).toBeInTheDocument();
    expect(screen.getByText('mocked relative time for 2026-05-22T10:00:00Z')).toBeInTheDocument();
    expect(screen.queryByText('(diedit)')).not.toBeInTheDocument();
  });

  it('displays (diedit) tag when updated_at differs from created_at', () => {
    const editedReply = {
      ...baseReply,
      updated_at: '2026-05-22T11:00:00Z',
    };
    renderComponent({ reply: editedReply });

    expect(screen.getByText('(diedit)')).toBeInTheDocument();
  });

  it('shows edit and delete buttons when the server marks the reply as mine', () => {
    renderComponent({ reply: { ...baseReply, is_mine: true } });

    expect(screen.getByRole('button', { name: /Edit/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hapus/i })).toBeInTheDocument();
  });

  it('ignores a legacy user_id on the row when is_mine is false', () => {
    renderComponent({ reply: { ...baseReply, user_id: 'user-123' }, currentUserId: 'user-123' });

    expect(screen.queryByRole('button', { name: /Edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus/i })).not.toBeInTheDocument();
  });

  it('shows only delete button for admins/moderators on non-owned replies', () => {
    // Non-owner, but moderator
    renderComponent({ userForumRole: 'moderator' });

    expect(screen.queryByRole('button', { name: /Edit/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hapus/i })).toBeInTheDocument();
  });

  it('hides edit and delete for a member when the reply is not mine', () => {
    renderComponent({ userForumRole: 'member' });

    expect(screen.queryByRole('button', { name: /Edit/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Hapus/i })).not.toBeInTheDocument();
  });

  it('handles inline editing flow', async () => {
    const onEditMock = vi.fn().mockResolvedValue(undefined);
    renderComponent({ reply: { ...baseReply, is_mine: true }, onEdit: onEditMock });

    // Click Edit button
    fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

    const textarea = screen.getByRole('textbox');
    expect(textarea).toHaveValue('This is a test reply');

    // Change text and click Simpan
    fireEvent.change(textarea, { target: { value: 'This is my newly edited reply' } });
    fireEvent.click(screen.getByRole('button', { name: /Simpan/i }));

    await waitFor(() => {
      expect(onEditMock).toHaveBeenCalledWith('reply-1', 'This is my newly edited reply');
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    });
  });

  it('resets content when inline editing is cancelled', () => {
    renderComponent({ reply: { ...baseReply, is_mine: true } });

    // Click Edit
    fireEvent.click(screen.getByRole('button', { name: /Edit/i }));

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Temporary content' } });

    // Click Batal
    fireEvent.click(screen.getByRole('button', { name: /Batal/i }));

    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByText('This is a test reply')).toBeInTheDocument();
  });

  it('handles deletion confirmation flow', async () => {
    const onDeleteMock = vi.fn().mockResolvedValue(undefined);
    renderComponent({ reply: { ...baseReply, is_mine: true }, onDelete: onDeleteMock });

    // Click Hapus
    fireEvent.click(screen.getByRole('button', { name: /Hapus/i }));

    // Dialog should open
    expect(screen.getByText('Hapus Balasan?')).toBeInTheDocument();

    // Click cancel in dialog (it has Batal cancel button)
    const cancelBtns = screen.getAllByRole('button', { name: /Batal/i });
    fireEvent.click(cancelBtns[0]);

    // Dialog should close
    await waitFor(() => {
      expect(screen.queryByText('Hapus Balasan?')).not.toBeInTheDocument();
    });

    // Open again and click action delete button
    fireEvent.click(screen.getByRole('button', { name: /Hapus/i }));
    // In Alert Dialog, the action button is "Hapus"
    const deleteActionBtn = screen.getAllByRole('button', { name: /Hapus/i }).find(btn => btn.className.includes('bg-destructive'));
    expect(deleteActionBtn).toBeInTheDocument();
    fireEvent.click(deleteActionBtn!);

    await waitFor(() => {
      expect(onDeleteMock).toHaveBeenCalledWith('reply-1');
    });
  });
});
