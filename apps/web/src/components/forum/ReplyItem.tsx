/**
 * @file ReplyItem.tsx
 * @description Individual reply row rendered inside a forum thread.
 * Displays the author's avatar, display name, relative timestamp, and content.
 * Owners and moderators/admins can inline-edit or delete the reply.
 * Deletion is confirmed via an `AlertDialog`.
 *
 * @module components/forum
 */

import { useState } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Pencil, Trash2, Loader2 } from 'lucide-react';
import { formatRelativeTime } from '@/lib/utils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/** Props for the {@link ReplyItem} component. */
interface ReplyItemProps {
  /** The reply data object fetched from Supabase. */
  reply: {
    id: string;
    content: string;
    created_at: string;
    updated_at: string;
    user_id: string;
    profiles: {
      display_name: string;
      avatar_url: string | null;
    } | null;
  };
  /** `user_id` of the authenticated user; used to determine ownership. */
  currentUserId: string | null;
  /** Forum role of the current user (`'member'`, `'moderator'`, or `'admin'`). */
  userForumRole: string;
  /** Async callback to save an edited reply. */
  onEdit: (replyId: string, newContent: string) => Promise<void>;
  /** Async callback to delete a reply. */
  onDelete: (replyId: string) => Promise<void>;
}

/**
 * Renders a single forum reply row with optional inline edit and delete actions.
 *
 * - Owners see Edit and Delete buttons.
 * - Admins/moderators see only the Delete button on others' replies.
 * - An `(edited)` label appears when `updated_at !== created_at`.
 *
 * @param props - {@link ReplyItemProps}
 */
const ReplyItem = ({
  reply,
  currentUserId,
  userForumRole,
  onEdit,
  onDelete
}: ReplyItemProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(reply.content);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  const isOwner = currentUserId === reply.user_id;
  const canDelete = isOwner || userForumRole === 'admin' || userForumRole === 'moderator';
  const isEdited = reply.updated_at !== reply.created_at;

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const handleSaveEdit = async () => {
    if (editContent.trim() === reply.content || editContent.trim().length === 0) {
      setIsEditing(false);
      setEditContent(reply.content);
      return;
    }

    setIsSubmitting(true);
    try {
      await onEdit(reply.id, editContent.trim());
      setIsEditing(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelEdit = () => {
    setIsEditing(false);
    setEditContent(reply.content);
  };

  const handleDelete = async () => {
    setIsSubmitting(true);
    try {
      await onDelete(reply.id);
      setShowDeleteDialog(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="flex gap-3 py-4 border-b border-border last:border-0">
        {/* Avatar */}
        <Avatar className="w-10 h-10 shrink-0">
          <AvatarImage
            src={reply.profiles?.avatar_url || undefined}
            alt={reply.profiles?.display_name || 'Pengguna Lama'}
          />
          <AvatarFallback className="bg-primary/10 text-primary">
            {getInitials(reply.profiles?.display_name || '?')}
          </AvatarFallback>
        </Avatar>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Header: Author + Timestamp */}
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="font-medium text-foreground">
              {reply.profiles?.display_name || 'Pengguna Lama'}
            </span>
            <span className="text-xs text-muted-foreground">
              {formatRelativeTime(reply.created_at)}
            </span>
            {isEdited && (
              <span className="text-xs text-muted-foreground italic">
                (diedit)
              </span>
            )}
          </div>

          {/* Content or Edit Form */}
          {isEditing ? (
            <div className="space-y-2">
              <Textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                disabled={isSubmitting}
                className="min-h-[80px]"
              />
              <div className="flex gap-2">
                <Button
                  onClick={handleSaveEdit}
                  disabled={isSubmitting || editContent.trim().length === 0}
                  size="sm"
                >
                  {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Simpan
                </Button>
                <Button
                  onClick={handleCancelEdit}
                  disabled={isSubmitting}
                  variant="ghost"
                  size="sm"
                >
                  Batal
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className="text-foreground/90 whitespace-pre-wrap wrap-break-word">
                {reply.content}
              </p>

              {/* Action Buttons */}
              {(isOwner || canDelete) && (
                <div className="flex gap-2 mt-2">
                  {isOwner && (
                    <Button
                      onClick={() => setIsEditing(true)}
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs"
                    >
                      <Pencil className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      onClick={() => setShowDeleteDialog(true)}
                      variant="ghost"
                      size="sm"
                      className="h-8 text-xs text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-3 w-3 mr-1" />
                      Hapus
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Balasan?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus balasan ini? Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isSubmitting}>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isSubmitting}
              className="bg-destructive hover:bg-destructive/90"
            >
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ReplyItem;
