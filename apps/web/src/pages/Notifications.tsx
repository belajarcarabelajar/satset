/**
 * @file Notifications centre page.
 *
 * @route /app/notifications
 * @access Protected — requires authentication.
 * @exports Notifications — Default page component for viewing and managing in-app notifications.
 * @see src/components/notifications/NotificationItem.tsx for the notification row component.
 * @see src/hooks/useNotifications.ts for the Notification type definition.
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Bell, Check, Inbox, Loader2, ArrowLeft } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useToast } from '@/hooks/use-toast';
import { Notification } from '@/hooks/useNotifications';
import NotificationItem from '@/components/notifications/NotificationItem';
import { Button } from '@/components/ui/button';

const NOTIFICATIONS_PER_PAGE = 20;

/**
 * Notifications centre page component.
 *
 * Fetches and displays the current user's in-app notifications with
 * pagination (20 per page). Supports marking individual notifications or all
 * notifications as read. Subscribes to Supabase Realtime for live updates.
 *
 * @route /app/notifications
 * @returns The Notifications page UI.
 */
const Notifications = () => {
  const { user } = useSupabaseAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);

  // Redirect if not authenticated
  useEffect(() => {
    if (!user) {
      navigate('/auth');
    }
  }, [user, navigate]);

  // Fetch notifications with offset-based pagination
  const fetchNotifications = useCallback(
    async (currentOffset: number, append = false) => {
      if (!user) return;

      if (append) {
        setIsLoadingMore(true);
      } else {
        setIsLoading(true);
      }

      try {
        const { data, error } = await supabase
          .from('notifications')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .range(currentOffset, currentOffset + NOTIFICATIONS_PER_PAGE - 1);

        if (error) {
          toast({
            title: 'Gagal memuat notifikasi',
            description: error.message,
            variant: 'destructive',
          });
          return;
        }

        const typedData = data as Notification[];

        if (append) {
          // Offset pages shift when rows are added or removed meanwhile, so a
          // row can come back on the next page.
          setNotifications((prev) => {
            const shown = new Set(prev.map((n) => n.id));
            return [...prev, ...typedData.filter((n) => !shown.has(n.id))];
          });
        } else {
          setNotifications(typedData);
        }

        setHasMore(typedData.length === NOTIFICATIONS_PER_PAGE);
        setOffset(currentOffset + typedData.length);
      } catch {
        toast({
          title: 'Terjadi kesalahan',
          description: 'Gagal memuat notifikasi. Silakan coba lagi.',
          variant: 'destructive',
        });
      } finally {
        setIsLoading(false);
        setIsLoadingMore(false);
      }
    },
    [user, toast]
  );

  // Initial fetch
  useEffect(() => {
    void fetchNotifications(0);
  }, [fetchNotifications]);

  // Mark single notification as read (optimistic)
  const handleMarkAsRead = async (id: string) => {
    if (!user) return;

    const notification = notifications.find((n) => n.id === id);
    if (!notification || notification.is_read) return;

    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        setNotifications((prev) =>
          prev.map((n) => (n.id === id ? { ...n, is_read: false } : n))
        );
        toast({
          title: 'Gagal menandai notifikasi',
          description: 'Silakan coba lagi.',
          variant: 'destructive',
        });
      }
    } catch {
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: false } : n))
      );
    }
  };

  // Mark all as read (optimistic)
  const handleMarkAllAsRead = async () => {
    if (!user) return;

    // Only the unread rows on screen: rows the user never saw stay unread.
    const shownUnreadIds = notifications.filter((n) => !n.is_read).map((n) => n.id);
    if (shownUnreadIds.length === 0) return;

    const previousNotifications = [...notifications];
    setNotifications((prev) =>
      prev.map((n) => (shownUnreadIds.includes(n.id) ? { ...n, is_read: true } : n))
    );

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .in('id', shownUnreadIds)
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) {
        setNotifications(previousNotifications);
        toast({
          title: 'Gagal menandai semua notifikasi',
          description: 'Silakan coba lagi.',
          variant: 'destructive',
        });
      }
    } catch {
      setNotifications(previousNotifications);
    }
  };

  // Dismiss notification (optimistic)
  const handleDismiss = async (id: string) => {
    if (!user) return;

    const notificationToDelete = notifications.find((n) => n.id === id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));

    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        if (notificationToDelete) {
          setNotifications((prev) =>
            [...prev, notificationToDelete].sort(
              (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime()
            )
          );
        }
        toast({
          title: 'Gagal menghapus notifikasi',
          description: 'Silakan coba lagi.',
          variant: 'destructive',
        });
      } else if (notificationToDelete) {
        // The deleted row no longer counts toward the server offset.
        setOffset((prev) => Math.max(0, prev - 1));
      }
    } catch {
      if (notificationToDelete) {
        setNotifications((prev) =>
          [...prev, notificationToDelete].sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
          )
        );
      }
    }
  };

  // Navigate based on notification type
  const handleNotificationClick = (notification: Notification) => {
    if (!notification.reference_type || !notification.reference_id) return;

    switch (notification.reference_type) {
      case 'achievement':
        navigate('/app/leaderboard');
        break;
      case 'thread':
      case 'reply':
        navigate(`/app/community/forum/t/${notification.reference_id}`);
        break;
    }
  };

  const handleLoadMore = () => {
    void fetchNotifications(offset, true);
  };

  const hasUnread = notifications.some((n) => !n.is_read);

  if (!user) return null;

  return (
    <>
      <Helmet>
        <title>Notifikasi — Satset</title>
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="max-w-2xl mx-auto px-4 py-8">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate(-1)}
              aria-label="Kembali"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div className="flex items-center gap-2 flex-1">
              <Bell className="w-5 h-5" />
              <h1 className="text-xl font-bold">Notifikasi</h1>
            </div>
            {hasUnread && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleMarkAllAsRead()}
              >
                <Check className="w-4 h-4 mr-1" />
                Tandai Semua Dibaca
              </Button>
            )}
          </div>

          {/* Content */}
          {isLoading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <Inbox className="w-16 h-16 text-foreground/20 mb-4" />
              <h2 className="text-lg font-medium text-foreground/60 mb-1">
                Belum ada notifikasi
              </h2>
              <p className="text-sm text-foreground/40">
                Notifikasi akan muncul saat ada aktivitas baru di thread forum
                Anda.
              </p>
            </div>
          ) : (
            <>
              <ul
                role="list"
                className="border border-border rounded-lg divide-y divide-border overflow-hidden"
              >
                {notifications.map((notification) => (
                  <NotificationItem
                    key={notification.id}
                    notification={notification}
                    onMarkAsRead={handleMarkAsRead}
                    onDismiss={handleDismiss}
                    onClick={() => handleNotificationClick(notification)}
                  />
                ))}
              </ul>

              {/* Load More */}
              {hasMore && (
                <div className="flex justify-center mt-6">
                  <Button
                    variant="outline"
                    onClick={handleLoadMore}
                    disabled={isLoadingMore}
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Memuat...
                      </>
                    ) : (
                      'Muat Lebih Banyak'
                    )}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default Notifications;
