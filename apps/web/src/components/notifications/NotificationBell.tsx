/**
 * @file NotificationBell.tsx
 * @description Bell icon button in the app header that triggers the notification
 * dropdown. Shows a badge with the total unread count (server notifications +
 * pending app update + agent inbox items waiting for import). Includes an ARIA live region for screen-reader
 * announcements when the unread count changes.
 *
 * Only renders when a user is authenticated.
 *
 * @module components/notifications
 */

import { useState, useEffect, useRef } from 'react';
import { Bell } from 'lucide-react';
import { useNotifications } from '@/hooks/useNotifications';
import { useAppUpdate } from '@/hooks/useAppUpdate';
import { useAuth } from '@/hooks/useAuth';
import { useAgentInbox } from '@/hooks/useAgentInbox';
import NotificationDropdown from './NotificationDropdown';
import { cn } from '@/lib/utils';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';

/**
 * Notification bell button with unread badge and popover dropdown.
 *
 * Combines server-side notifications (from {@link useNotifications}) with
 * client-side app update availability (from {@link useAppUpdate}) into a
 * single unread count. Returns `null` when no user is logged in.
 *
 * Accessibility: an `aria-live="polite"` region announces count changes to
 * screen readers.
 */
const NotificationBell = () => {
  const { user } = useAuth();
  const {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    updateNotificationReference,
  } = useNotifications();
  const { updateAvailable, newVersion, applyUpdate, dismissUpdate } = useAppUpdate();
  const agentInbox = useAgentInbox();

  const [open, setOpen] = useState(false);

  // Total unread: server notifications + app update (if available) + waiting agent items
  const totalUnread = unreadCount + (updateAvailable ? 1 : 0) + agentInbox.count;

  // Screen reader announcement state
  const [announcement, setAnnouncement] = useState('');
  const prevUnreadCount = useRef(totalUnread);

  useEffect(() => {
    if (totalUnread > prevUnreadCount.current) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- guarded: only when new notifications arrive
      setAnnouncement(`Notifikasi baru. ${totalUnread} belum dibaca.`);
    } else if (totalUnread === 0 && prevUnreadCount.current > 0) {
      setAnnouncement('Semua notifikasi sudah dibaca.');
    }
    prevUnreadCount.current = totalUnread;
  }, [totalUnread]);

  // Agent items have no realtime channel, so opening the bell re-reads the inbox.
  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void agentInbox.refetch();
  };

  // Don't render if user is not logged in
  if (!user) {
    return null;
  }

  const displayCount = totalUnread > 99 ? '99+' : totalUnread.toString();

  return (
    <>
      {/* Screen reader live region for notification announcements */}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
        role="status"
      >
        {announcement}
      </div>

      <Popover open={open} onOpenChange={handleOpenChange}>
        <PopoverTrigger asChild>
          <button
            className={cn(
              'relative p-2 rounded-lg transition-colors',
              open
                ? 'bg-muted'
                : 'hover:bg-muted'
            )}
            aria-label={`Notifikasi${totalUnread > 0 ? ` (${totalUnread} belum dibaca)` : ''}`}
            disabled={isLoading}
          >
            <Bell className="w-5 h-5 text-foreground" />

            {/* Badge counter */}
            {totalUnread > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-semibold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-1">
                {displayCount}
              </span>
            )}
          </button>
        </PopoverTrigger>

        <PopoverContent
          className="w-96 max-w-[calc(100vw-1rem)] p-0 border-border shadow-lg"
          align="end"
          sideOffset={8}
          collisionPadding={8}
        >
          <NotificationDropdown
            notifications={notifications}
            onMarkAsRead={markAsRead}
            onMarkAllAsRead={markAllAsRead}
            onDismiss={dismissNotification}
            updateNotificationReference={updateNotificationReference}
            onClose={() => setOpen(false)}
            agentInbox={agentInbox}
            appUpdate={
              updateAvailable
                ? {
                  available: true,
                  newVersion,
                  onApply: applyUpdate,
                  onDismiss: dismissUpdate,
                }
                : undefined
            }
          />
        </PopoverContent>
      </Popover>
    </>
  );
};

export default NotificationBell;
