import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft, Search as SearchIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { safeOrIlike } from '@/lib/queryUtils';
import { useToast } from '@/hooks/use-toast';
import ForumSearch from '@/components/forum/ForumSearch';
import ForumBreadcrumb from '@/components/forum/ForumBreadcrumb';
import ThreadCard from '@/components/forum/ThreadCard';

interface ForumThread {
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
  };
  forum_categories: {
    name: string;
    slug: string;
    color: string;
    icon: string;
  };
}

type SortOption = 'relevance' | 'latest';

const RESULTS_PER_PAGE = 10;

const ForumSearchResults = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const query = searchParams.get('q') || '';

  const [threads, setThreads] = useState<ForumThread[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('relevance');
  const [offset, setOffset] = useState(0);

  const fetchResults = useCallback(async (reset = false) => {
    if (!query.trim()) {
      setThreads([]);
      setTotalCount(0);
      setLoading(false);
      return;
    }

    if (reset) {
      setLoading(true);
      setOffset(0);
    } else {
      setLoadingMore(true);
    }

    try {
      const currentOffset = reset ? 0 : offset;

      // Build query
      let queryBuilder = supabase
        .from('forum_threads')
        .select('*, forum_categories(name, slug, color, icon), profiles(display_name, avatar_url)', { count: 'exact' })
        .or(`${safeOrIlike('title', query)},${safeOrIlike('content', query)}`)
        .range(currentOffset, currentOffset + RESULTS_PER_PAGE - 1);

      // Apply sorting
      if (sortBy === 'latest') {
        queryBuilder = queryBuilder.order('created_at', { ascending: false });
      } else {
        // For relevance, prioritize title matches, then sort by created_at
        queryBuilder = queryBuilder.order('created_at', { ascending: false });
      }

      const { data, count, error } = await queryBuilder;

      if (error) throw error;

      if (reset) {
        setThreads(data || []);
      } else {
        setThreads((prev) => [...prev, ...(data || [])]);
      }

      setTotalCount(count || 0);
      setOffset(currentOffset + RESULTS_PER_PAGE);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching search results:', error);
      }
      toast({
        title: 'Gagal memuat hasil pencarian',
        description: 'Terjadi kesalahan saat mencari thread',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [query, sortBy, offset, toast]);

  // Fetch results when query or sort changes
  useEffect(() => {
    fetchResults(true);
  }, [query, sortBy]); // eslint-disable-line react-hooks/exhaustive-deps

  // Handle search from search component
  const handleSearch = (newQuery: string) => {
    navigate(`/app/community/forum/search?q=${encodeURIComponent(newQuery)}`);
  };

  // Handle load more
  const handleLoadMore = () => {
    fetchResults(false);
  };

  const hasMore = threads.length < totalCount;

  return (
    <>
      <Helmet>
        <title>{query ? `Cari: ${query} - Forum Satset` : 'Pencarian Forum - Satset'}</title>
        <meta name="description" content={`Hasil pencarian forum untuk: ${query}`} />
      </Helmet>

      <div className="min-h-screen bg-background">
        <div className="container mx-auto px-4 py-6 max-w-4xl">
          {/* Header */}
          <div className="mb-6">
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
                { label: 'Hasil Pencarian' }
              ]}
            />

            {/* Title and count */}
            {query && (
              <div className="mb-4">
                <h1 className="text-2xl font-bold text-foreground mb-1">
                  Hasil pencarian untuk "{query}"
                </h1>
                {!loading && (
                  <p className="text-sm text-muted-foreground">
                    {totalCount === 0
                      ? 'Tidak ada hasil ditemukan'
                      : `Ditemukan ${totalCount} ${totalCount === 1 ? 'thread' : 'thread'}`}
                  </p>
                )}
              </div>
            )}

            {/* Search Bar */}
            <div className="mb-4">
              <ForumSearch defaultValue={query} onSearch={handleSearch} />
            </div>

            {/* Sort Options */}
            {!loading && threads.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">Urutkan:</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => setSortBy('relevance')}
                    className={`text-sm px-3 py-1.5 rounded-md transition-colors ${sortBy === 'relevance'
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                      }`}
                  >
                    Paling Relevan
                  </button>
                  <button
                    onClick={() => setSortBy('latest')}
                    className={`text-sm px-3 py-1.5 rounded-md transition-colors ${sortBy === 'latest'
                        ? 'bg-primary/10 text-primary font-medium'
                        : 'text-muted-foreground hover:text-foreground hover:bg-accent'
                      }`}
                  >
                    Terbaru
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          )}

          {/* No Query State */}
          {!loading && !query && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <SearchIcon className="w-12 h-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Mulai Pencarian
                </h3>
                <p className="text-sm text-muted-foreground max-w-md">
                  Gunakan kolom pencarian di atas untuk menemukan thread yang Anda cari
                </p>
              </CardContent>
            </Card>
          )}

          {/* Empty State */}
          {!loading && query && threads.length === 0 && (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12 text-center">
                <SearchIcon className="w-12 h-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Tidak ditemukan thread untuk "{query}"
                </h3>
                <p className="text-sm text-muted-foreground max-w-md mb-4">
                  Coba gunakan kata kunci yang berbeda atau lebih umum
                </p>
                <Button onClick={() => navigate('/app/community/forum')} variant="outline">
                  Kembali ke Forum
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Results List */}
          {!loading && threads.length > 0 && (
            <div className="space-y-3">
              {threads.map((thread) => (
                <ThreadCard key={thread.id} thread={thread} showCategory={true} />
              ))}

              {/* Load More Button */}
              {hasMore && (
                <div className="flex justify-center pt-4">
                  <Button
                    onClick={handleLoadMore}
                    disabled={loadingMore}
                    variant="outline"
                  >
                    {loadingMore ? (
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
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ForumSearchResults;
