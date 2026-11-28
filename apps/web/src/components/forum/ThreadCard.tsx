/**
 * @file ThreadCard.tsx
 * @description Clickable card that summarises a forum thread in a list.
 * Displays the author avatar, name, optional pin/lock/category badges,
 * thread title, a content snippet, and engagement stats (replies, views,
 * relative time). Clicking navigates to the thread detail page.
 *
 * @module components/forum
 */

import { useNavigate } from 'react-router';
import { MessageCircle, Eye, Pin, Lock } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import ForumCategoryBadge from './ForumCategoryBadge';
import { formatRelativeTime } from '@/lib/utils';

/** Props for the {@link ThreadCard} component. */
interface ThreadCardProps {
  /** Thread data fetched from Supabase (joined with profiles and forum_categories). */
  thread: {
    id: string;
    title: string;
    content: string;
    is_pinned: boolean;
    is_locked: boolean;
    reply_count: number;
    view_count: number;
    created_at: string;
    last_reply_at: string | null;
    profiles: {
      display_name: string;
      avatar_url: string | null;
    } | null;
    forum_categories?: {
      name: string;
      slug: string;
      color: string;
      icon: string;
    };
  };
  /** When `true`, a {@link ForumCategoryBadge} is rendered in the header row. */
  showCategory?: boolean;
}

/**
 * Summary card for a single forum thread.
 *
 * Clicking the card navigates to `/app/community/forum/t/:id`.
 * The displayed timestamp is `last_reply_at` when available, otherwise
 * `created_at`.
 *
 * @param props - {@link ThreadCardProps}
 */
const ThreadCard = ({ thread, showCategory = false }: ThreadCardProps) => {
  const navigate = useNavigate();

  const handleClick = () => {
    navigate(`/app/community/forum/t/${thread.id}`);
  };

  const contentSnippet =
    thread.content.length > 100
      ? thread.content.substring(0, 100) + '...'
      : thread.content;

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  const displayTime = thread.last_reply_at || thread.created_at;

  return (
    <div
      onClick={handleClick}
      className="bg-card border border-border rounded-lg p-3 sm:p-4 hover:border-primary/50 transition-colors cursor-pointer active:bg-muted/50"
    >
      <div className="flex gap-2.5 sm:gap-3">
        {/* Avatar — smaller on mobile */}
        <Avatar className="w-8 h-8 sm:w-10 sm:h-10 shrink-0">
          <AvatarImage
            src={thread.profiles?.avatar_url || undefined}
            alt={thread.profiles?.display_name || 'Pengguna Lama'}
          />
          <AvatarFallback className="bg-primary/10 text-primary text-xs sm:text-sm">
            {getInitials(thread.profiles?.display_name || '?')}
          </AvatarFallback>
        </Avatar>

        {/* Content */}
        <div className="flex-1 min-w-0">
          {/* Header: Author + Badges */}
          <div className="flex items-center gap-1.5 sm:gap-2 mb-1 flex-wrap">
            <span className="text-xs sm:text-sm font-medium text-foreground/80">
              {thread.profiles?.display_name || 'Pengguna Lama'}
            </span>
            {thread.is_pinned && (
              <Badge variant="secondary" className="text-[10px] sm:text-xs gap-0.5 sm:gap-1 px-1.5 py-0">
                <Pin className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                <span className="hidden sm:inline">Disematkan</span>
              </Badge>
            )}
            {thread.is_locked && (
              <Badge variant="secondary" className="text-[10px] sm:text-xs gap-0.5 sm:gap-1 px-1.5 py-0">
                <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                <span className="hidden sm:inline">Terkunci</span>
              </Badge>
            )}
            {showCategory && thread.forum_categories && (
              <ForumCategoryBadge
                name={thread.forum_categories.name}
                color={thread.forum_categories.color}
                size="sm"
              />
            )}
          </div>

          {/* Title */}
          <h3 className="text-sm sm:text-base font-semibold text-foreground mb-1 line-clamp-1">
            {thread.title}
          </h3>

          {/* Content Snippet — hidden on very small mobile */}
          <p className="text-xs sm:text-sm text-foreground/70 dark:text-foreground/80 mb-2 sm:mb-3 line-clamp-2">
            {contentSnippet}
          </p>

          {/* Footer: Stats + Time */}
          <div className="flex items-center gap-3 sm:gap-4 text-[11px] sm:text-xs text-foreground/60 dark:text-foreground/70">
            <span className="flex items-center gap-1">
              <MessageCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              {thread.reply_count}
            </span>
            <span className="flex items-center gap-1">
              <Eye className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              {thread.view_count}
            </span>
            <span className="ml-auto">
              {formatRelativeTime(displayTime)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ThreadCard;
