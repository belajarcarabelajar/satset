/**
 * @file ReplyEditor.tsx
 * @description Compose area for writing a new reply to a forum thread.
 * Shows the current user's avatar alongside a `<Textarea>`, an
 * `AttachmentUploader`, and a submit button. Supports `Ctrl/Cmd + Enter`
 * as a keyboard shortcut to submit.
 *
 * @module components/forum
 */

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Loader2 } from 'lucide-react';
import AttachmentUploader, { type Attachment } from '@/components/forum/AttachmentUploader';

/** Props for the {@link ReplyEditor} component. */
interface ReplyEditorProps {
  /** ID of the thread being replied to (passed through for context). */
  threadId: string;
  /** Supabase user ID of the current user; forwarded to `AttachmentUploader`. */
  userId: string;
  /** URL of the current user's avatar image. */
  userAvatarUrl: string | null;
  /** Display name shown in the avatar fallback initials. */
  userDisplayName: string;
  /** Async callback invoked on submit with the trimmed reply text and any attachments. */
  onReplySubmitted: (content: string, attachments: Attachment[]) => Promise<void>;
  /** When `true`, the textarea and submit button are disabled. */
  disabled?: boolean;
}

/**
 * Reply compose area for forum threads.
 *
 * Renders the user's avatar, a resizable textarea, an {@link AttachmentUploader},
 * a character counter, and a submit button. Clears content and attachments on
 * successful submission.
 *
 * @param props - {@link ReplyEditorProps}
 */
const ReplyEditor = ({
  userId,
  userAvatarUrl,
  userDisplayName,
  onReplySubmitted,
  disabled = false,
}: ReplyEditorProps) => {
  const [content, setContent] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const handleSubmit = async () => {
    if (content.trim().length === 0 || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await onReplySubmitted(content.trim(), attachments);
      setContent('');
      setAttachments([]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="flex gap-2 sm:gap-3">
      {/* Avatar — smaller on mobile */}
      <Avatar className="w-8 h-8 sm:w-10 sm:h-10 shrink-0">
        <AvatarImage src={userAvatarUrl || undefined} alt={userDisplayName} />
        <AvatarFallback className="bg-primary/10 text-primary text-xs sm:text-sm">
          {getInitials(userDisplayName)}
        </AvatarFallback>
      </Avatar>

      {/* Editor */}
      <div className="flex-1 min-w-0">
        <Textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Tulis balasan..."
          disabled={disabled || isSubmitting}
          className="min-h-[100px] resize-y text-sm sm:text-base"
        />

        {/* Attachment Uploader */}
        <div className="mt-3">
          <AttachmentUploader
            userId={userId}
            attachments={attachments}
            onAttachmentsChange={setAttachments}
            disabled={disabled || isSubmitting}
          />
        </div>

        <div className="flex items-center justify-between mt-3">
          <span className="text-xs text-muted-foreground">
            {content.length > 0 && `${content.length} karakter`}
          </span>

          <Button
            onClick={handleSubmit}
            disabled={content.trim().length === 0 || isSubmitting || disabled}
            size="sm"
            className="min-h-[44px] px-4"
          >
            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            <span className="hidden sm:inline">Kirim Reply</span>
            <span className="sm:hidden">Kirim</span>
          </Button>
        </div>

        {/* Keyboard hint — desktop only */}
        {content.length > 0 && !isSubmitting && (
          <p className="text-xs text-muted-foreground mt-1 hidden sm:block">
            Tekan Ctrl+Enter untuk mengirim
          </p>
        )}
      </div>
    </div>
  );
};

export default ReplyEditor;
