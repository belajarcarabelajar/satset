/**
 * @file NotificationItem.tsx
 * @description Individual notification row rendered inside
 * {@link NotificationDropdown}. Displays a type-specific icon, title, optional
 * body text, a Telegram process-note call-to-action for `telegram_inbox`
 * notifications, and a relative timestamp. Unread items have a blue dot
 * indicator and a highlighted background.
 *
 * @module components/notifications
 */

import { X, Trophy, MessageCircle, Megaphone, CreditCard } from 'lucide-react';
import { Notification } from '@/hooks/useNotifications';
import { formatRelativeTime, cn } from '@/lib/utils';

/** Props for the {@link NotificationItem} component. */
interface NotificationItemProps {
  /** The notification data from Supabase (via {@link useNotifications}). */
  notification: Notification;
  /** Called with the notification `id` to mark it as read. */
  onMarkAsRead: (id: string) => Promise<void>;
  /** Called with the notification `id` to permanently dismiss/delete it. */
  onDismiss: (id: string) => Promise<void>;
  /** Optional click handler, called after marking as read. */
  onClick?: () => void;
}

/**
 * Single notification list item.
 *
 * The main content area is keyboard-accessible (`role="button"`, `tabIndex={0}`).
 * The dismiss button is a sibling element (not nested) to avoid invalid HTML
 * nesting of interactive elements.
 *
 * @param props - {@link NotificationItemProps}
 */
const NotificationItem = ({
  notification,
  onMarkAsRead,
  onDismiss,
  onClick,
}: NotificationItemProps) => {
  // Get icon based on notification type
  const getIcon = () => {
    switch (notification.type) {
      case 'achievement':
        return <Trophy className="w-5 h-5 text-yellow-500" />;
      case 'forum_reply':
        return <MessageCircle className="w-5 h-5 text-blue-500" />;
      case 'subscription':
        return <CreditCard className="w-5 h-5 text-emerald-500" />;
      case 'system':
        return <Megaphone className="w-5 h-5 text-purple-500" />;
      case 'telegram':
        return <MessageCircle className="w-5 h-5 text-blue-400" />;
      default:
        return <Megaphone className="w-5 h-5 text-gray-500" />;
    }
  };

  const handleClick = async () => {
    // Mark as read if unread
    if (!notification.is_read) {
      await onMarkAsRead(notification.id);
    }
    // Trigger navigation
    if (onClick) {
      onClick();
    }
  };

  const handleDismiss = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await onDismiss(notification.id);
  };

  return (
    <li
      className={cn(
        'group flex items-stretch transition-colors relative',
        notification.is_read
          ? 'hover:bg-muted/50'
          : 'bg-primary/5 hover:bg-primary/10'
      )}
    >
      {/* Unread indicator dot */}
      {!notification.is_read && (
        <div
          className="absolute left-1 top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-blue-500"
          aria-hidden="true"
        />
      )}

      {/* Main clickable content area — NOT a <button>, so dismiss <button> is a sibling, not nested */}
      <div
        className="flex-1 flex items-start gap-3 p-3 pl-6 cursor-pointer min-w-0"
        onClick={() => void handleClick()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            void handleClick();
          }
        }}
        aria-label={`${notification.is_read ? '' : 'Belum dibaca: '}${notification.title}${notification.body ? '. ' + notification.body : ''}`}
      >
        {/* Icon */}
        <div className="shrink-0 mt-0.5">
          {getIcon()}
        </div>

        {/* Text content */}
        <div className="flex-1 min-w-0">
          <p
            className={cn(
              'text-sm font-medium truncate',
              notification.is_read
                ? 'text-foreground/70'
                : 'text-foreground'
            )}
          >
            {notification.title}
          </p>
          {notification.body && (
            <p className="text-xs text-foreground/60 line-clamp-2 mt-0.5">
              {notification.body}
            </p>
          )}
          {notification.reference_type === 'telegram_inbox' && (
            <p className="text-xs font-semibold text-blue-500 hover:text-blue-600 mt-1 flex items-center gap-1">
              Proses Catatan
            </p>
          )}
          <p className="text-xs text-foreground/50 mt-1">
            {formatRelativeTime(notification.created_at)}
          </p>
        </div>
      </div>

      {/* Dismiss button — sibling of clickable area, NOT nested inside it */}
      <div className="flex items-start p-3 pl-0">
        <button
          onClick={handleDismiss}
          className="shrink-0 p-1 rounded hover:bg-muted transition-all opacity-50 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
          title="Hapus notifikasi"
          aria-label={`Hapus notifikasi: ${notification.title}`}
        >
          <X className="w-4 h-4 text-foreground/50" />
        </button>
      </div>
    </li>
  );
};

export default NotificationItem;
