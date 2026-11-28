import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ArrowLeft, Search, X } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogGrid } from '@/components/blog/BlogGrid';
import { BlogPagination } from '@/components/blog/BlogPagination';
import { BlogCategoryFilter } from '@/components/blog/BlogCategoryFilter';
import { BlogTagCloud } from '@/components/blog/BlogTagCloud';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { blogService } from '@/services/BlogService';
import { useDebounce } from '@/hooks/useDebounce';
import type { BlogPost, BlogCategory, BlogTag } from '@/types/blog';

const POSTS_PER_PAGE = 12;

function BlogHomeContent() {
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput.trim(), 300);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [postsResult, categoriesData, tagsData] = await Promise.all([
        debouncedSearch
          ? blogService.searchPublished(debouncedSearch, currentPage, POSTS_PER_PAGE)
          : blogService.listPublished(currentPage, POSTS_PER_PAGE),
        blogService.getCategories(),
        blogService.getTags(),
      ]);
      setPosts(postsResult.data);
      setTotalCount(postsResult.count);
      setCategories(categoriesData);
      setTags(tagsData);
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to fetch blog data:', error);
      }
    } finally {
      setLoading(false);
    }
  }, [currentPage, debouncedSearch]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Reset to page 1 when search query changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const totalPages = Math.ceil(totalCount / POSTS_PER_PAGE);

  return (
    <>
      <BlogSEO
        title="Blog"
        description="Read the latest articles, tutorials, and updates from the Satset team."
        url="https://satset.belajarcarabelajar.com/blog"
      />

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/">
            <Button variant="ghost" size="icon" aria-label="Back to home">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">Blog</h1>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              placeholder="Search articles..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9 pr-9"
              aria-label="Search blog posts"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <BlogCategoryFilter categories={categories} />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
          <div className="lg:col-span-3">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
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
          </div>

          <aside className="hidden lg:block">
            <BlogTagCloud tags={tags} />
          </aside>
        </div>
      </main>
    </>
  );
}

const BlogHome = () => (
  <BlogErrorBoundary>
    <BlogHomeContent />
  </BlogErrorBoundary>
);

export default BlogHome;
