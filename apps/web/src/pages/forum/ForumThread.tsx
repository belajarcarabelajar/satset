import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Separator } from '@/components/ui/separator';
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
import {
  ArrowLeft,
  Pin,
  Lock,
  MessageCircle,
  Eye,
  Loader2,
  Trash2,
  LockOpen,
  PinOff,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { forumApi } from '@/api/forumApi';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useToast } from '@/hooks/use-toast';
import { formatRelativeTime } from '@/lib/utils';
import ForumCategoryBadge from '@/components/forum/ForumCategoryBadge';
import ForumBreadcrumb from '@/components/forum/ForumBreadcrumb';
import ForumSkeleton from '@/components/forum/ForumSkeleton';
import ReplyItem from '@/components/forum/ReplyItem';
import ReplyEditor from '@/components/forum/ReplyEditor';
import AttachmentDisplay from '@/components/forum/AttachmentDisplay';
import { type Attachment } from '@/components/forum/AttachmentUploader';

interface ThreadProfile {
  display_name: string;
  avatar_url: string | null;
}

interface ThreadCategory {
  id: string;
  name: string;
  slug: string;
  color: string;
  icon: string;
}

interface ForumThread {
  id: string;
  title: string;
  content: string;
  is_pinned: boolean;
  is_locked: boolean;
  view_count: number;
  reply_count: number;
  created_at: string;
  user_id: string;
  category_id: string;
  attachments: Attachment[];
  profiles: ThreadProfile | null;
  forum_categories: ThreadCategory;
}

interface ReplyProfile {
  display_name: string;
  avatar_url: string | null;
}

interface ForumReply {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
  user_id: string;
  attachments: Attachment[];
  profiles: ReplyProfile | null;
}

interface UserProfile {
  forum_role: string;
  display_name: string;
  avatar_url: string | null;
}

const ForumThread = () => {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();
  const { toast } = useToast();

  const [thread, setThread] = useState<ForumThread | null>(null);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [threadNotFound, setThreadNotFound] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  // A response for a thread the user already navigated away from must not overwrite the current one.
  const currentThreadIdRef = useRef(threadId);
  currentThreadIdRef.current = threadId;

  const isAdmin = userProfile?.forum_role === 'admin';
  const isModerator = userProfile?.forum_role === 'moderator';
  const canModerate = isAdmin || isModerator;
  const _isThreadOwner = user?.id === thread?.user_id;

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word[0])
      .join('')
      .toUpperCase()
      .substring(0, 2);
  };

  // Fetch thread and replies
  const fetchData = useCallback(async () => {
    if (!threadId) return;
    const isStale = () => currentThreadIdRef.current !== threadId;

    setLoading(true);
    try {
      const { data: threadData, error: threadError } = await supabase
        .from('forum_threads')
        .select(`
          *,
          forum_categories(id, name, slug, color, icon),
          profiles!forum_threads_user_id_profiles_fkey(display_name, avatar_url)
        `)
        .eq('id', threadId)
        .single();

      if (isStale()) return;
      if (threadError) {
        if (import.meta.env.DEV) {
          console.log('[ERROR]', 'Error fetching thread:', threadError);
        }
        setThreadNotFound(true);
        return;
      }
      setThread(threadData as ForumThread);

      const { data: repliesData, error: repliesError } = await supabase
        .from('forum_replies')
        .select('*, profiles!forum_replies_user_id_profiles_fkey(display_name, avatar_url)')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true });

      if (isStale()) return;
      if (repliesError) {
        if (import.meta.env.DEV) {
          console.log('[WARN]', 'Error fetching replies:', repliesError);
        }
      }
      setReplies((repliesData as ForumReply[]) || []);

      const viewedKey = `forum_viewed_${threadId}`;
      if (!sessionStorage.getItem(viewedKey)) {
        await forumApi.incrementThreadView(threadId);
        sessionStorage.setItem(viewedKey, 'true');
      }

      if (user) {
        await forumApi.upsertReadStatus(threadId, user.id);
      }
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error fetching thread:', error);
      }
      if (!isStale()) setThreadNotFound(true);
    } finally {
      if (!isStale()) setLoading(false);
    }
  }, [threadId, user]);

  const fetchUserProfile = useCallback(async () => {
    if (!user) {
      setUserProfile(null);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('forum_role, display_name, avatar_url')
        .eq('id', user.id)
        .single();

      if (error) throw error;
      setUserProfile(data as UserProfile);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error fetching user profile:', error);
      }
    }
  }, [user]);

  useEffect(() => {
    fetchData();
    fetchUserProfile();
  }, [fetchData, fetchUserProfile]);

  // Realtime subscription for new replies
  useEffect(() => {
    if (!threadId) return;

    const channel = supabase
      .channel(`thread-${threadId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'forum_replies',
          filter: `thread_id=eq.${threadId}`,
        },
        async (payload) => {
          const { data: newReply } = await supabase
            .from('forum_replies')
            .select('*, profiles!forum_replies_user_id_profiles_fkey(display_name, avatar_url)')
            .eq('id', payload.new.id)
            .single();

          if (newReply) {
            setReplies((prev) => [...prev, newReply as ForumReply]);
          }
        }
      )
      .subscribe();

    realtimeChannelRef.current = channel;

    return () => {
      if (realtimeChannelRef.current) {
        supabase.removeChannel(realtimeChannelRef.current);
        realtimeChannelRef.current = null;
      }
    };
  }, [threadId]);

  // Handle reply submission
  const handleReplySubmit = async (content: string, attachments: Attachment[] = []) => {
    if (!user || !threadId) return;

    try {
      const { error } = await forumApi.insertReply(threadId, user.id, content, attachments);

      if (error) throw error;

      toast({
        title: 'Balasan terkirim',
        description: 'Balasan Anda berhasil dipublikasikan',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error posting reply:', error);
      }
      toast({
        title: 'Gagal mengirim balasan',
        description: 'Terjadi kesalahan saat mengirim balasan. Silakan coba lagi.',
        variant: 'destructive',
      });
      throw error;
    }
  };

  // Handle reply edit
  const handleReplyEdit = async (replyId: string, newContent: string) => {
    try {
      const { error } = await supabase
        .from('forum_replies')
        .update({ content: newContent })
        .eq('id', replyId);

      if (error) throw error;

      setReplies((prev) =>
        prev.map((reply) =>
          reply.id === replyId
            ? { ...reply, content: newContent, updated_at: new Date().toISOString() }
            : reply
        )
      );

      toast({
        title: 'Balasan diperbarui',
        description: 'Perubahan Anda telah disimpan',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error editing reply:', error);
      }
      toast({
        title: 'Gagal memperbarui balasan',
        description: 'Terjadi kesalahan saat memperbarui balasan',
        variant: 'destructive',
      });
      throw error;
    }
  };

  // Handle reply delete
  const handleReplyDelete = async (replyId: string) => {
    try {
      const { error } = await supabase
        .from('forum_replies')
        .delete()
        .eq('id', replyId);

      if (error) throw error;

      setReplies((prev) => prev.filter((reply) => reply.id !== replyId));

      toast({
        title: 'Balasan dihapus',
        description: 'Balasan telah berhasil dihapus',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error deleting reply:', error);
      }
      toast({
        title: 'Gagal menghapus balasan',
        description: 'Terjadi kesalahan saat menghapus balasan',
        variant: 'destructive',
      });
      throw error;
    }
  };

  // Handle pin/unpin
  const handleTogglePin = async () => {
    if (!thread || !threadId || thread.id !== threadId) return;

    try {
      const { error } = await supabase
        .from('forum_threads')
        .update({ is_pinned: !thread.is_pinned })
        .eq('id', threadId);

      if (error) throw error;

      setThread({ ...thread, is_pinned: !thread.is_pinned });
      toast({
        title: thread.is_pinned ? 'Thread dilepas pin' : 'Thread dipasang pin',
        description: thread.is_pinned
          ? 'Thread tidak lagi muncul di bagian atas'
          : 'Thread sekarang muncul di bagian atas kategori',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error toggling pin:', error);
      }
      toast({
        title: 'Gagal mengubah status pin',
        description: 'Terjadi kesalahan. Silakan coba lagi.',
        variant: 'destructive',
      });
    }
  };

  // Handle lock/unlock
  const handleToggleLock = async () => {
    if (!thread || !threadId || thread.id !== threadId) return;

    try {
      const { error } = await supabase
        .from('forum_threads')
        .update({ is_locked: !thread.is_locked })
        .eq('id', threadId);

      if (error) throw error;

      setThread({ ...thread, is_locked: !thread.is_locked });
      toast({
        title: thread.is_locked ? 'Thread dibuka' : 'Thread dikunci',
        description: thread.is_locked
          ? 'Pengguna sekarang dapat membalas thread ini'
          : 'Pengguna tidak dapat lagi membalas thread ini',
      });
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error toggling lock:', error);
      }
      toast({
        title: 'Gagal mengubah status kunci',
        description: 'Terjadi kesalahan. Silakan coba lagi.',
        variant: 'destructive',
      });
    }
  };

  // Handle delete thread
  const handleDeleteThread = async () => {
    if (!threadId || !thread || thread.id !== threadId) return;

    setIsDeleting(true);
    try {
      const { error } = await supabase
        .from('forum_threads')
        .delete()
        .eq('id', threadId);

      if (error) throw error;

      toast({
        title: 'Thread dihapus',
        description: 'Thread telah berhasil dihapus',
      });

      navigate(`/app/community/forum/c/${thread.forum_categories.slug}`);
    } catch (error) {
      if (import.meta.env.DEV) {
        console.log("[ERROR]", 'Error deleting thread:', error);
      }
      toast({
        title: 'Gagal menghapus thread',
        description: 'Terjadi kesalahan saat menghapus thread',
        variant: 'destructive',
      });
    } finally {
      setIsDeleting(false);
      setShowDeleteDialog(false);
    }
  };

  if (loading) {
    return (
      <>
        <Helmet>
          <title>Thread Forum — Satset Notetaking</title>
          <meta name="description" content="Memuat thread forum..." />
        </Helmet>
        <div className="container max-w-5xl mx-auto px-4 py-6 sm:py-8">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/app/community/forum')}
            className="mb-4 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Kembali ke Forum
          </Button>
          <ForumBreadcrumb
            items={[
              { label: 'Community', href: '/app/community' },
              { label: 'Forum', href: '/app/community/forum' },
              { label: 'Memuat...' },
            ]}
          />
          <ForumSkeleton variant="thread" count={3} />
        </div>
      </>
    );
  }

  if (threadNotFound || !thread) {
    return (
      <>
        <Helmet>
          <title>Thread Tidak Ditemukan — Satset Notetaking</title>
          <meta name="description" content="Thread forum yang Anda cari tidak ditemukan" />
        </Helmet>
        <div className="container max-w-5xl mx-auto px-4 py-6 sm:py-8">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/app/community/forum')}
            className="mb-4 min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4 mr-2" />
            Kembali ke Forum
          </Button>
          <ForumBreadcrumb
            items={[
              { label: 'Community', href: '/app/community' },
              { label: 'Forum', href: '/app/community/forum' },
              { label: '404' },
            ]}
          />
          <Card className="mt-8">
            <div className="p-8 sm:p-12 text-center">
              <AlertCircle className="w-12 h-12 sm:w-16 sm:h-16 mx-auto mb-4 text-muted-foreground" />
              <h2 className="text-xl sm:text-2xl font-bold mb-2">Thread Tidak Ditemukan</h2>
              <p className="text-sm sm:text-base text-muted-foreground mb-6">
                Thread yang Anda cari tidak tersedia atau telah dihapus.
              </p>
              <Button onClick={() => navigate('/app/community/forum')} className="min-h-[44px]">
                Kembali ke Forum
              </Button>
            </div>
          </Card>
        </div>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{thread.title} — Forum Satset</title>
        <meta name="description" content={thread.content.substring(0, 160)} />
      </Helmet>

      <div className="container max-w-5xl mx-auto px-4 py-6 sm:py-8">
        {/* Back Button */}
        <Button
          onClick={() => navigate(-1)}
          variant="ghost"
          size="sm"
          className="mb-4 min-h-[44px]"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Kembali
        </Button>

        <ForumBreadcrumb
          items={[
            { label: 'Community', href: '/app/community' },
            { label: 'Forum', href: '/app/community/forum' },
            {
              label: thread.forum_categories.name,
              href: `/app/community/forum/c/${thread.forum_categories.slug}`,
            },
            { label: thread.title },
          ]}
        />

        {/* Thread Card */}
        <Card className="p-4 sm:p-6 mb-6">
          {/* Header */}
          <div className="mb-4">
            <h1 className="text-xl sm:text-2xl md:text-3xl font-bold mb-3">
              {thread.title}
            </h1>

            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap mb-3">
              <ForumCategoryBadge
                name={thread.forum_categories.name}
                color={thread.forum_categories.color}
              />
              {thread.is_pinned && (
                <Badge variant="secondary" className="gap-0.5 sm:gap-1 text-[10px] sm:text-xs">
                  <Pin className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  <span className="hidden sm:inline">Dipasang</span>
                </Badge>
              )}
              {thread.is_locked && (
                <Badge variant="secondary" className="gap-0.5 sm:gap-1 text-[10px] sm:text-xs">
                  <Lock className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                  <span className="hidden sm:inline">Dikunci</span>
                </Badge>
              )}
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              <Avatar className="w-8 h-8 sm:w-10 sm:h-10">
                <AvatarImage
                  src={thread.profiles?.avatar_url || undefined}
                  alt={thread.profiles?.display_name || 'Pengguna Lama'}
                />
                <AvatarFallback className="bg-primary/10 text-primary text-xs sm:text-sm">
                  {getInitials(thread.profiles?.display_name || '?')}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-sm sm:text-base font-medium">{thread.profiles?.display_name || 'Pengguna Lama'}</p>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  {formatRelativeTime(thread.created_at)}
                </p>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="prose dark:prose-invert max-w-none mb-4">
            <p className="whitespace-pre-wrap wrap-break-word text-sm sm:text-base">{thread.content}</p>
          </div>

          {/* Thread Attachments */}
          <AttachmentDisplay attachments={thread.attachments || []} />

          {/* Stats — icon-only on mobile */}
          <div className="flex items-center gap-3 sm:gap-4 text-xs sm:text-sm text-muted-foreground mt-4">
            <div className="flex items-center gap-1">
              <Eye className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>
                {thread.view_count}
                <span className="hidden sm:inline"> tampilan</span>
              </span>
            </div>
            <div className="flex items-center gap-1">
              <MessageCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>
                {thread.reply_count}
                <span className="hidden sm:inline"> balasan</span>
              </span>
            </div>
          </div>

          {/* Admin Actions */}
          {canModerate && (
            <>
              <Separator className="my-4" />
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={handleTogglePin}
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] text-xs sm:text-sm"
                >
                  {thread.is_pinned ? (
                    <>
                      <PinOff className="h-4 w-4 mr-1 sm:mr-2" />
                      <span className="hidden sm:inline">Lepas Pin</span>
                      <span className="sm:hidden">Unpin</span>
                    </>
                  ) : (
                    <>
                      <Pin className="h-4 w-4 mr-1 sm:mr-2" />
                      Pin
                    </>
                  )}
                </Button>
                <Button
                  onClick={handleToggleLock}
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] text-xs sm:text-sm"
                >
                  {thread.is_locked ? (
                    <>
                      <LockOpen className="h-4 w-4 mr-1 sm:mr-2" />
                      <span className="hidden sm:inline">Buka Kunci</span>
                      <span className="sm:hidden">Unlock</span>
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4 mr-1 sm:mr-2" />
                      <span className="hidden sm:inline">Kunci Thread</span>
                      <span className="sm:hidden">Kunci</span>
                    </>
                  )}
                </Button>
                {isAdmin && (
                  <Button
                    onClick={() => setShowDeleteDialog(true)}
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive min-h-[44px] text-xs sm:text-sm"
                  >
                    <Trash2 className="h-4 w-4 mr-1 sm:mr-2" />
                    <span className="hidden sm:inline">Hapus Thread</span>
                    <span className="sm:hidden">Hapus</span>
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>

        {/* Replies Section */}
        <div className="mb-6">
          <h2 className="text-lg sm:text-xl font-bold mb-4">
            Balasan ({replies.length})
          </h2>

          {replies.length > 0 ? (
            <Card className="p-3 sm:p-4">
              {replies.map((reply) => (
                <ReplyItem
                  key={reply.id}
                  reply={reply}
                  currentUserId={user?.id || null}
                  userForumRole={userProfile?.forum_role || 'member'}
                  onEdit={handleReplyEdit}
                  onDelete={handleReplyDelete}
                />
              ))}
            </Card>
          ) : (
            <Card className="p-6 sm:p-8 text-center">
              <MessageCircle className="h-10 w-10 sm:h-12 sm:w-12 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm sm:text-base text-muted-foreground">
                Belum ada balasan. Jadilah yang pertama membalas!
              </p>
            </Card>
          )}
        </div>

        {/* Reply Form */}
        {user && userProfile ? (
          thread.is_locked ? (
            <Card className="p-4 sm:p-6 text-center">
              <Lock className="h-6 w-6 sm:h-8 sm:w-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm sm:text-base text-muted-foreground font-medium">
                🔒 Thread ini dikunci
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Balasan baru tidak dapat ditambahkan
              </p>
            </Card>
          ) : (
            <Card className="p-4 sm:p-6">
              <h3 className="text-base sm:text-lg font-semibold mb-4">Tulis Balasan</h3>
              <ReplyEditor
                threadId={threadId!}
                userId={user.id}
                userAvatarUrl={userProfile.avatar_url}
                userDisplayName={userProfile.display_name}
                onReplySubmitted={handleReplySubmit}
              />
            </Card>
          )
        ) : user ? (
          thread.is_locked ? (
            <Card className="p-4 sm:p-6 text-center">
              <Lock className="h-6 w-6 sm:h-8 sm:w-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-sm sm:text-base text-muted-foreground font-medium">
                🔒 Thread ini dikunci
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                Balasan baru tidak dapat ditambahkan
              </p>
            </Card>
          ) : (
            <Card className="p-4 sm:p-6">
              <h3 className="text-base sm:text-lg font-semibold mb-4">Tulis Balasan</h3>
              <ReplyEditor
                threadId={threadId!}
                userId={user.id}
                userAvatarUrl={userProfile?.avatar_url ?? null}
                userDisplayName={userProfile?.display_name ?? user.email?.split('@')[0] ?? 'Anda'}
                onReplySubmitted={handleReplySubmit}
              />
            </Card>
          )
        ) : (
          <Card className="p-4 sm:p-6 text-center">
            <p className="text-sm sm:text-base text-muted-foreground mb-3">
              Login untuk membalas thread ini
            </p>
            <Button onClick={() => navigate('/auth')} className="min-h-[44px]">
              Login / Daftar
            </Button>
          </Card>
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent className="mx-4 sm:mx-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus Thread?</AlertDialogTitle>
            <AlertDialogDescription>
              Apakah Anda yakin ingin menghapus thread ini? Semua balasan juga akan dihapus.
              Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="min-h-[44px]">
              Batal
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteThread}
              disabled={isDeleting}
              className="bg-destructive hover:bg-destructive/90 min-h-[44px]"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Hapus Thread
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

export default ForumThread;

