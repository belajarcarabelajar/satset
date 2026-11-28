import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowLeft, Plus, MessageSquare, TrendingUp, Home } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import ThreadCard from '@/components/forum/ThreadCard';
import ForumBreadcrumb from '@/components/forum/ForumBreadcrumb';
import ForumSkeleton from '@/components/forum/ForumSkeleton';
import { useToast } from '@/hooks/use-toast';
import { forumService, ForumCategory, ForumThread } from '@/services/ForumService';

const ForumHome = () => {
  const navigate = useNavigate();
  const { user } = useSupabaseAuth();
  const { toast } = useToast();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [latestThreads, setLatestThreads] = useState<ForumThread[]>([]);
  const [loading, setLoading] = useState(true);

  const realtimeChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [categoriesData, threadsData] = await Promise.all([
        forumService.getCategories(),
        forumService.getLatestThreads(10)
      ]);

      setCategories(categoriesData);
      setLatestThreads(threadsData);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching forum data:', error);
      }
      toast({
        title: 'Gagal memuat data forum',
        description: 'Terjadi kesalahan saat mengambil data forum',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Setup realtime subscription for new threads
  useEffect(() => {
    const channel = supabase.channel('forum-threads-home')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'forum_threads',
        },
        async (payload) => {
          try {
            const newThread = await forumService.getThreadById(payload.new.id);

            if (newThread) {
              setLatestThreads(prev => [newThread, ...prev].slice(0, 10));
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
  }, []);

  const handleCategoryClick = (category: ForumCategory) => {
    navigate(`/app/community/forum/c/${category.slug}`);
  };

  const handleNewThread = () => {
    if (!user) {
      navigate('/auth');
      return;
    }

    if (!user.email_confirmed_at) {
      toast({
        title: "Verifikasi Email Diperlukan",
        description: "Silakan verifikasi email Anda terlebih dahulu untuk membuat thread.",
        variant: "destructive",
      });
      return;
    }

    navigate('/app/community/forum/new');
  };

  const handleKeyDown = (e: React.KeyboardEvent, category: ForumCategory) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCategoryClick(category);
    }
  };

  return (
    <>
      <Helmet>
        <title>Forum Komunitas — Satset Notetaking</title>
        <meta name="description" content="Diskusi, tanya jawab, dan berbagi ide tentang Satset Notetaking dengan komunitas" />
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-8 max-w-7xl">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-2 mb-4">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/app')}
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Kembali mencatat
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate('/')}
              >
                <Home className="w-4 h-4 mr-2" />
                Home
              </Button>
            </div>

            <ForumBreadcrumb
              items={[
                { label: 'Community', href: '/app/community' },
                { label: 'Forum' }
              ]}
            />

            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <h1 className="text-3xl font-bold text-foreground mb-2">
                  Forum Komunitas
                </h1>
                <p className="text-foreground/70 dark:text-foreground/80">
                  Diskusi, tanya jawab, dan berbagi ide dengan komunitas Satset
                </p>
              </div>
              <Button onClick={handleNewThread}>
                <Plus className="w-4 h-4 mr-2" />
                Buat Thread Baru
              </Button>
            </div>
          </div>

          {loading ? (
            <ForumSkeleton variant="home" />
          ) : (
            <>
              {/* Categories Grid */}
              <div className="mb-12">
                <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
                  <MessageSquare className="w-5 h-5" />
                  Kategori Forum
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {categories.map((category) => (
                    <Card
                      key={category.id}
                      className="hover:border-primary/50 transition-colors cursor-pointer focus:outline-hidden focus:ring-2 focus:ring-primary focus:ring-offset-2"
                      onClick={() => handleCategoryClick(category)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => handleKeyDown(e, category)}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="text-3xl shrink-0">
                            {category.icon}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h3 className="font-semibold text-foreground">
                                {category.name}
                              </h3>
                              {category.is_restricted && (
                                <span className="text-xs bg-foreground/10 text-foreground/60 dark:text-foreground/70 px-1.5 py-0.5 rounded-full">
                                  ✏️ Admin
                                </span>
                              )}
                            </div>
                            <p className="text-sm text-foreground/70 dark:text-foreground/80 mb-2 line-clamp-2">
                              {category.description}
                            </p>
                            <div className="flex items-center gap-2 text-xs text-foreground/60 dark:text-foreground/70">
                              <MessageSquare className="w-3.5 h-3.5" />
                              <span>{category.thread_count} thread</span>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>

              {/* Latest Threads */}
              <div>
                <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5" />
                  Thread Terbaru
                </h2>
                <div className="space-y-3">
                  {latestThreads.length === 0 ? (
                    <Card>
                      <CardContent className="p-8 text-center">
                        <p className="text-foreground/70 dark:text-foreground/80">
                          Belum ada thread. Jadilah yang pertama membuat thread!
                        </p>
                      </CardContent>
                    </Card>
                  ) : (
                    latestThreads.map((thread) => (
                      <ThreadCard
                        key={thread.id}
                        thread={thread}
                        showCategory={true}
                      />
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default ForumHome;
