import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ArrowLeft, Plus, AlertCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import ThreadCard from '@/components/forum/ThreadCard';
import ForumBreadcrumb from '@/components/forum/ForumBreadcrumb';
import ForumSkeleton from '@/components/forum/ForumSkeleton';
import { useToast } from '@/hooks/use-toast';
import { forumService, ForumCategory, ForumThread, SortOption } from '@/services/ForumService';

const ForumCategoryPage = () => {
  const { categorySlug } = useParams<{ categorySlug: string }>();
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();
  const { toast } = useToast();

  const [category, setCategory] = useState<ForumCategory | null>(null);
  const [threads, setThreads] = useState<ForumThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [categoryNotFound, setCategoryNotFound] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [userForumRole, setUserForumRole] = useState<string>('member');
  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const THREADS_PER_PAGE = 10;

  // Fetch user forum role
  useEffect(() => {
    if (!user) return;
    supabase
      .from('profiles')
      .select('forum_role')
      .eq('id', user.id)
      .single()
      .then(({ data }) => {
        if (data) setUserForumRole(data.forum_role || 'member');
      });
  }, [user]);

  const isAdminOrMod = userForumRole === 'admin' || userForumRole === 'moderator';
  const canCreateThread = !category?.is_restricted || isAdminOrMod;

  const fetchCategory = useCallback(async () => {
    if (!categorySlug) return;
    try {
      const data = await forumService.getCategoryBySlug(categorySlug);
      setCategory(data);
      setCategoryNotFound(false);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching category:', error);
      }
      setCategoryNotFound(true);
      setLoading(false);
    }
  }, [categorySlug]);

  // Stable fetchThreads — no `threads` or `page` in deps (uses functional updates)
  const fetchThreads = useCallback(async (reset = false, pageOverride?: number) => {
    if (!category) return;

    setLoading(true);
    const currentPage = reset ? 0 : (pageOverride ?? 0);

    try {
      const data = await forumService.getThreadsByCategory(category.id, {
        sortBy,
        page: currentPage,
        limit: THREADS_PER_PAGE
      });

      if (reset) {
        setThreads(data || []);
        setPage(0);
      } else {
        setThreads(prev => [...prev, ...(data || [])]);
      }

      setHasMore((data?.length || 0) === THREADS_PER_PAGE);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching threads:', error);
      }
      toast({
        title: 'Gagal memuat thread',
        description: 'Terjadi kesalahan saat mengambil data thread',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setInitialLoaded(true);
    }
  }, [category, sortBy, toast]);

  useEffect(() => {
    if (categorySlug) {
      fetchCategory();
    }
  }, [categorySlug, fetchCategory]);

  // Fetch threads when category loads or sort changes
  useEffect(() => {
    if (category) {
      fetchThreads(true);
    }
  }, [category, sortBy, fetchThreads]);

  // Setup realtime subscription for new threads in this category
  useEffect(() => {
    if (!category?.id) return;

    const channel = supabase.channel(`forum-threads-category-${category.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'forum_threads',
          filter: `category_id=eq.${category.id}`,
        },
        async (payload) => {
          try {
            const newThread = await forumService.getThreadById(payload.new.id);
            if (newThread) {
              setThreads(prev => [newThread, ...prev]);
            }
          } catch (error) {
            if (import.meta.env.DEV) {
               
              console.log("[ERROR]", "Error fetching new thread details", error);
            }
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
  }, [category?.id]);

  const handleLoadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    fetchThreads(false, nextPage);
  };

  const handleNewThread = () => {
    if (!user) {
      navigate('/auth');
      return;
    }
    navigate('/app/community/forum/new', { state: { categoryId: category?.id } });
  };

  const handleSortChange = (value: string) => {
    setSortBy(value as SortOption);
    setPage(0);
  };

  if (!initialLoaded && !category) {
    return (
      <>
        <Helmet>
          <title>Kategori Forum — Satset Notetaking</title>
          <meta name="description" content="Diskusi dalam kategori forum Satset Notetaking" />
        </Helmet>
        <div className="min-h-screen bg-background">
          <div className="container mx-auto px-4 py-8 max-w-7xl">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/app/community/forum')}
              className="mb-4"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Forum
            </Button>
            <ForumBreadcrumb
              items={[
                { label: 'Community', href: '/app/community' },
                { label: 'Forum', href: '/app/community/forum' },
                { label: 'Memuat...' }
              ]}
            />
            <ForumSkeleton variant="category" count={5} />
          </div>
        </div>
      </>
    );
  }

  if (categoryNotFound || !category) {
    return (
      <>
        <Helmet>
          <title>Kategori Tidak Ditemukan — Satset Notetaking</title>
          <meta name="description" content="Kategori forum yang Anda cari tidak ditemukan" />
        </Helmet>
        <div className="min-h-screen bg-background">
          <div className="container mx-auto px-4 py-8 max-w-7xl">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/app/community/forum')}
              className="mb-4"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Forum
            </Button>
            <ForumBreadcrumb
              items={[
                { label: 'Community', href: '/app/community' },
                { label: 'Forum', href: '/app/community/forum' },
                { label: '404' }
              ]}
            />
            <Card className="mt-8">
              <CardContent className="p-12 text-center">
                <AlertCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground" />
                <h2 className="text-2xl font-bold mb-2">Kategori Tidak Ditemukan</h2>
                <p className="text-muted-foreground mb-6">
                  Kategori yang Anda cari tidak tersedia atau telah dihapus.
                </p>
                <Button onClick={() => navigate('/app/community/forum')}>
                  Kembali ke Forum
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{category.name} — Forum Komunitas — Satset Notetaking</title>
        <meta name="description" content={category.description || `Diskusi tentang ${category.name} di Forum Komunitas Satset`} />
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8 max-w-5xl">
          {/* Header */}
          <div className="mb-8">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate('/app/community/forum')}
              className="mb-4"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Kembali ke Forum
            </Button>

            <ForumBreadcrumb
              items={[
                { label: 'Community', href: '/app/community' },
                { label: 'Forum', href: '/app/community/forum' },
                { label: category.name }
              ]}
            />

            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="flex items-start gap-3">
                <div className="text-4xl shrink-0">
                  {category.icon}
                </div>
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <h1 className="text-3xl font-bold text-foreground">
                      {category.name}
                    </h1>
                    {category.is_restricted && (
                      <span className="text-xs bg-foreground/10 text-foreground/60 dark:text-foreground/70 px-1.5 py-0.5 rounded-full">
                        ✏️ Admin
                      </span>
                    )}
                  </div>
                  <p className="text-foreground/70 dark:text-foreground/80">
                    {category.description}
                  </p>
                  <p className="text-sm text-foreground/60 dark:text-foreground/70 mt-1">
                    {category.thread_count} thread
                    {category.is_restricted && !isAdminOrMod && (
                      <span className="ml-2">· Hanya admin yang dapat membuat thread di kategori ini</span>
                    )}
                  </p>
                </div>
              </div>
              {canCreateThread && (
                <Button onClick={handleNewThread}>
                  <Plus className="w-4 h-4 mr-2" />
                  Buat Thread Baru
                </Button>
              )}
            </div>
          </div>

          {/* Sorting Tabs */}
          <div className="mb-6">
            <Tabs value={sortBy} onValueChange={handleSortChange}>
              <TabsList>
                <TabsTrigger value="newest">Terbaru</TabsTrigger>
                <TabsTrigger value="active">Paling Aktif</TabsTrigger>
                <TabsTrigger value="mostViewed">Terbanyak Dilihat</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Threads List */}
          <div className="space-y-3">
            {!initialLoaded ? (
              <ForumSkeleton variant="category" count={3} />
            ) : threads.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <div className="text-4xl mb-4">{category.icon}</div>
                  <h3 className="text-lg font-semibold text-foreground mb-2">
                    Belum ada thread
                  </h3>
                  <p className="text-foreground/70 dark:text-foreground/80 mb-4">
                    {canCreateThread
                      ? 'Jadilah yang pertama membuat thread di kategori ini!'
                      : 'Belum ada postingan dari admin di kategori ini.'
                    }
                  </p>
                  {canCreateThread && (
                    <Button onClick={handleNewThread}>
                      <Plus className="w-4 h-4 mr-2" />
                      Buat Thread Pertama
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <>
                {threads.map((thread) => (
                  <ThreadCard
                    key={thread.id}
                    thread={{
                      ...thread,
                      forum_categories: {
                        name: category.name,
                        slug: category.slug,
                        color: category.color,
                        icon: category.icon,
                      },
                    }}
                    showCategory={false}
                  />
                ))}

                {/* Load More Button */}
                {hasMore && (
                  <div className="flex justify-center pt-4">
                    <Button
                      variant="outline"
                      onClick={handleLoadMore}
                      disabled={loading}
                    >
                      {loading ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary mr-2"></div>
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
      </div>
    </>
  );
};

export default ForumCategoryPage;
