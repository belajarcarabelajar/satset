import { useState, useMemo } from 'react';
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
import { listCategories, listTags, searchPosts } from '@/lib/blogContent';
import { useDebounce } from '@/hooks/useDebounce';

const POSTS_PER_PAGE = 12;

function BlogHomeContent() {
  // The page belongs to the query it was chosen for, so a new query starts on page 1.
  const [paging, setPaging] = useState({ query: '', page: 1 });
  const [searchInput, setSearchInput] = useState('');
  const debouncedSearch = useDebounce(searchInput.trim(), 300);
  const matches = useMemo(() => searchPosts(debouncedSearch), [debouncedSearch]);
  const categories = useMemo(() => listCategories(), []);
  const tags = useMemo(() => listTags(), []);

  const currentPage = paging.query === debouncedSearch ? paging.page : 1;
  const setCurrentPage = (page: number) => setPaging({ query: debouncedSearch, page });

  const totalPages = Math.ceil(matches.length / POSTS_PER_PAGE);
  const posts = matches.slice((currentPage - 1) * POSTS_PER_PAGE, currentPage * POSTS_PER_PAGE);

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
            <BlogGrid posts={posts} />
            <BlogPagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
            />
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
