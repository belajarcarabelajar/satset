import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReplyEditor from '../ReplyEditor';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockUploaderProps = vi.fn();
vi.mock('@/components/forum/AttachmentUploader', () => ({
  default: (props: {
    onAttachmentsChange: (files: { name: string; url: string; type: string; size: number }[]) => void;
    attachments: { name: string; url: string; type: string; size: number }[];
  }) => {
    mockUploaderProps(props);
    const { onAttachmentsChange, attachments } = props;
    return (
      <div data-testid="mock-uploader">
        <button onClick={() => onAttachmentsChange([...attachments, { name: 'mocked.png', url: 'mocked-url', type: 'image/png', size: 100 }])}>
          Add Mock Attachment
        </button>
      </div>
    );
  },
}));

describe('ReplyEditor Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const defaultProps = {
    threadId: 'thread-123',
    userAvatarUrl: '/my-avatar.png',
    userDisplayName: 'Jane Doe',
    onReplySubmitted: vi.fn(),
    disabled: false,
  };

  const renderComponent = (props = {}) => {
    return render(<ReplyEditor {...defaultProps} {...props} />);
  };

  it('renders author avatar, textarea, uploader and submit button', () => {
    renderComponent();

    // Check textarea placeholder
    expect(screen.getByPlaceholderText('Tulis balasan...')).toBeInTheDocument();

    // Check uploader mock
    expect(screen.getByTestId('mock-uploader')).toBeInTheDocument();

    // Check submit button (desktop layout text or mobile layout text)
    expect(screen.getByRole('button', { name: /Kirim/i })).toBeInTheDocument();
  });

  it('does not pass a user id to the attachment uploader', () => {
    renderComponent();

    expect(mockUploaderProps).toHaveBeenCalled();
    for (const [props] of mockUploaderProps.mock.calls) {
      expect(props).not.toHaveProperty('userId');
    }
  });

  it('shows character count when text is typed', () => {
    renderComponent();

    const textarea = screen.getByPlaceholderText('Tulis balasan...');
    fireEvent.change(textarea, { target: { value: 'Hello world' } });

    expect(screen.getByText('11 karakter')).toBeInTheDocument();
  });

  it('enables the submit button only when textarea contains text', () => {
    renderComponent();

    const button = screen.getByRole('button', { name: /Kirim/i });
    expect(button).toBeDisabled();

    const textarea = screen.getByPlaceholderText('Tulis balasan...');
    fireEvent.change(textarea, { target: { value: '   ' } }); // spaces only
    expect(button).toBeDisabled();

    fireEvent.change(textarea, { target: { value: 'Valid reply' } });
    expect(button).not.toBeDisabled();
  });

  it('submits reply with attachments when submit button is clicked', async () => {
    const onReplySubmittedMock = vi.fn().mockResolvedValue(undefined);
    renderComponent({ onReplySubmitted: onReplySubmittedMock });

    const textarea = screen.getByPlaceholderText('Tulis balasan...');
    fireEvent.change(textarea, { target: { value: 'This is my response' } });

    const addAttachmentBtn = screen.getByText('Add Mock Attachment');
    fireEvent.click(addAttachmentBtn);

    const submitBtn = screen.getByRole('button', { name: /Kirim/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(onReplySubmittedMock).toHaveBeenCalledWith('This is my response', [
        { name: 'mocked.png', url: 'mocked-url', type: 'image/png', size: 100 },
      ]);
      // Textarea and attachments should be cleared on success
      expect(textarea).toHaveValue('');
    });
  });

  it('supports Ctrl+Enter or Cmd+Enter to submit', async () => {
    const onReplySubmittedMock = vi.fn().mockResolvedValue(undefined);
    renderComponent({ onReplySubmitted: onReplySubmittedMock });

    const textarea = screen.getByPlaceholderText('Tulis balasan...');
    fireEvent.change(textarea, { target: { value: 'Shortcut submission' } });

    fireEvent.keyDown(textarea, { key: 'Enter', ctrlKey: true });

    await waitFor(() => {
      expect(onReplySubmittedMock).toHaveBeenCalledWith('Shortcut submission', []);
      expect(textarea).toHaveValue('');
    });
  });

  it('disables controls when disabled prop is true', () => {
    renderComponent({ disabled: true });

    const textarea = screen.getByPlaceholderText('Tulis balasan...');
    expect(textarea).toBeDisabled();

    const button = screen.getByRole('button', { name: /Kirim/i });
    expect(button).toBeDisabled();
  });
});
