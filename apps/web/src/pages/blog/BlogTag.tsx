import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Tag } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogGrid } from '@/components/blog/BlogGrid';
import { BlogPagination } from '@/components/blog/BlogPagination';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { blogService } from '@/services/BlogService';
import type { BlogPost, BlogTag as BlogTagType } from '@/types/blog';

const POSTS_PER_PAGE = 12;

function BlogTagContent() {
  const { slug } = useParams<{ slug: string }>();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [tag, setTag] = useState<BlogTagType | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const fetchData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    try {
      const result = await blogService.listByTag(slug, currentPage, POSTS_PER_PAGE);
      setPosts(result.data);
      setTotalCount(result.count);
      setTag(result.tag);
    } catch (error: unknown) {
      // PGRST116 is the legacy PostgREST code for .single() with no rows
      const supaError = error as { code?: string };
      if (supaError.code === 'PGRST116') {
        setNotFound(true);
      } else if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to fetch tag data:', error);
      }
    } finally {
      setLoading(false);
    }
  }, [slug, currentPage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [slug]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const totalPages = Math.ceil(totalCount / POSTS_PER_PAGE);

  return (
    <>
      <BlogSEO
        title={tag ? `#${tag.name} — Blog` : 'Tag — Blog'}
        description={`Browse posts tagged with ${tag?.name ?? 'this tag'}.`}
        url={`https://satset.belajarcarabelajar.com/blog/tag/${slug}`}
      />

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/blog">
            <Button variant="ghost" size="icon" aria-label="Back to blog">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-muted-foreground" />
            <h1 className="text-3xl font-bold">
              {tag?.name || 'Tag'}
            </h1>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
          </div>
        ) : notFound ? (
          <div className="text-center py-16 text-muted-foreground">
            <Tag className="h-10 w-10 mx-auto mb-3 opacity-50" />
            <p className="text-lg font-medium">Tag not found</p>
            <p className="text-sm mt-1 mb-4">
              The tag &ldquo;{slug}&rdquo; does not exist or has been removed.
            </p>
            <Link to="/blog">
              <Button variant="outline" size="sm">Browse all posts</Button>
            </Link>
          </div>
        ) : (
          <>
            <BlogGrid posts={posts} />
            <BlogPagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
          </>
        )}
      </main>
    </>
  );
}

const BlogTag = () => (
  <BlogErrorBoundary>
    <BlogTagContent />
  </BlogErrorBoundary>
);

export default BlogTag;
