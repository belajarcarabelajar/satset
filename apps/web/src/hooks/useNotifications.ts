import { useState, useEffect, useCallback, useRef } from 'react';
import { createUserRealtimeChannel } from '@/utils/realtimeUtils';
import { useSupabaseAuth } from './useSupabaseAuth';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';

export interface Notification {
  id: string;
  user_id: string;
  type: 'achievement' | 'forum_reply' | 'system' | 'subscription' | 'telegram';
  title: string;
  body: string | null;
  reference_type: 'achievement' | 'thread' | 'reply' | 'billing' | 'telegram_inbox' | 'note' | null;
  reference_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface UseNotificationsReturn {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  dismissNotification: (id: string) => Promise<void>;
  updateNotificationReference: (id: string, refType: string, refId: string, newTitle: string) => Promise<void>;
}

export function useNotifications(): UseNotificationsReturn {
  const { user } = useSupabaseAuth();
  const { toast } = useToast();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  // Ref to track latest notifications for use in callbacks
  // without adding notifications to dependency arrays
  const notificationsRef = useRef<Notification[]>([]);
  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  // Fetch notifications and unread count concurrently
  const fetchNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);

      // Run both queries concurrently instead of sequentially
      const [dataResult, countResult] = await Promise.all([
        supabase
          .from('notifications')
          .select('id, user_id, type, title, body, reference_type, reference_id, is_read, created_at')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(20),
        supabase
          .from('notifications')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('is_read', false),
      ]);

      if (dataResult.error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error fetching notifications:', dataResult.error);
        }
        setNotifications([]);
      } else {
        setNotifications(dataResult.data as Notification[]);
      }

      if (countResult.error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error fetching unread count:', countResult.error);
        }
        setUnreadCount(0);
      } else {
        setUnreadCount(countResult.count || 0);
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[useNotifications] Unexpected error:', error);
      }
      setNotifications([]);
      setUnreadCount(0);
    } finally {
      setIsLoading(false);
    }
  }, [user]);

  // Mark a single notification as read
  const markAsRead = useCallback(async (id: string) => {
    if (!user) return;

    // Skip if already read
    const notification = notificationsRef.current.find(n => n.id === id);
    if (!notification || notification.is_read) return;

    // Optimistic update
    setNotifications(prev =>
      prev.map(notif =>
        notif.id === id ? { ...notif, is_read: true } : notif
      )
    );
    setUnreadCount(prev => Math.max(0, prev - 1));

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error marking as read:', error);
        }
        // Re-fetch authoritative state from server
        void fetchNotifications();
        toast({
          title: 'Gagal menandai notifikasi',
          description: 'Tidak dapat menandai notifikasi sebagai dibaca. Silakan coba lagi.',
          variant: 'destructive',
        });
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[useNotifications] Unexpected error in markAsRead:', error);
      }
      void fetchNotifications();
      toast({
        title: 'Gagal menandai notifikasi',
        description: 'Terjadi kesalahan. Silakan coba lagi.',
        variant: 'destructive',
      });
    }
  }, [user, toast, fetchNotifications]);

  // Mark all notifications as read
  const markAllAsRead = useCallback(async () => {
    if (!user) return;

    // Optimistic update
    setNotifications(prev =>
      prev.map(notif => ({ ...notif, is_read: true }))
    );
    setUnreadCount(0);

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', user.id)
        .eq('is_read', false);

      if (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error marking all as read:', error);
        }
        // Re-fetch authoritative state from server
        void fetchNotifications();
        toast({
          title: 'Gagal menandai semua notifikasi',
          description: 'Tidak dapat menandai semua notifikasi sebagai dibaca. Silakan coba lagi.',
          variant: 'destructive',
        });
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[useNotifications] Unexpected error in markAllAsRead:', error);
      }
      void fetchNotifications();
      toast({
        title: 'Gagal menandai semua notifikasi',
        description: 'Terjadi kesalahan. Silakan coba lagi.',
        variant: 'destructive',
      });
    }
  }, [user, toast, fetchNotifications]);

  // Dismiss (delete) a notification
  const dismissNotification = useCallback(async (id: string) => {
    if (!user) return;

    // Use ref to access current notifications without dependency
    const notificationToDelete = notificationsRef.current.find(n => n.id === id);
    const wasUnread = notificationToDelete && !notificationToDelete.is_read;

    // Optimistic update
    setNotifications(prev => prev.filter(notif => notif.id !== id));
    if (wasUnread) {
      setUnreadCount(prev => Math.max(0, prev - 1));
    }

    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error dismissing notification:', error);
        }
        // Re-fetch authoritative state from server
        void fetchNotifications();
        toast({
          title: 'Gagal menghapus notifikasi',
          description: 'Tidak dapat menghapus notifikasi. Silakan coba lagi.',
          variant: 'destructive',
        });
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[useNotifications] Unexpected error in dismissNotification:', error);
      }
      void fetchNotifications();
      toast({
        title: 'Gagal menghapus notifikasi',
        description: 'Terjadi kesalahan. Silakan coba lagi.',
        variant: 'destructive',
      });
    }
  }, [user, toast, fetchNotifications]);

  // Update a notification's reference to point to a new entity (e.g., from inbox to document note)
  const updateNotificationReference = useCallback(async (id: string, refType: string, refId: string, newTitle: string) => {
    if (!user) return;

    // Optimistic update
    setNotifications(prev =>
      prev.map(notif =>
        notif.id === id ? { ...notif, reference_type: refType as Notification['reference_type'], reference_id: refId, title: newTitle } : notif
      )
    );

    try {
      const { error } = await supabase
        .from('notifications')
        .update({ reference_type: refType, reference_id: refId, title: newTitle })
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[useNotifications] Error updating notification reference:', error);
        }
        void fetchNotifications();
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[useNotifications] Unexpected error in updateNotificationReference:', error);
      }
      void fetchNotifications();
    }
  }, [user, fetchNotifications]);

  // Initial fetch
  useEffect(() => {
    void fetchNotifications();
  }, [fetchNotifications]);

  // Realtime subscription for new notifications
  useEffect(() => {
    if (!user) return;

    const channel = createUserRealtimeChannel({
      userId: user.id,
      channelName: 'notifications',
      table: 'notifications',
      events: {
        onInsert: (row) => {
          const newNotification = row as Notification;
          setNotifications(prev => [newNotification, ...prev].slice(0, 20));
          if (!newNotification.is_read) {
            setUnreadCount(prev => prev + 1);
          }
        },
        onUpdate: (row) => {
          const updatedNotification = row as Notification;
          setNotifications(prev =>
            prev.map(notif =>
              notif.id === updatedNotification.id ? updatedNotification : notif
            )
          );
          // Note: unread count adjustment requires old row state.
          // Kept inline here since the delta logic is notifications-specific.
        },
        onDelete: (oldRow) => {
          const deletedId = oldRow.id;
          setNotifications(prev => prev.filter(notif => notif.id !== deletedId));
        },
      },
    });

    return () => { void channel.unsubscribe(); };
  }, [user]);

  // Auto-refetch on tab focus (visibility change)
  useEffect(() => {
    if (!user) return;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void fetchNotifications();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [user, fetchNotifications]);

  return {
    notifications,
    unreadCount,
    isLoading,
    markAsRead,
    markAllAsRead,
    dismissNotification,
    updateNotificationReference,
  };
}
