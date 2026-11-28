import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogGrid } from '@/components/blog/BlogGrid';
import { BlogPagination } from '@/components/blog/BlogPagination';
import { BlogCategoryFilter } from '@/components/blog/BlogCategoryFilter';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { blogService } from '@/services/BlogService';
import type { BlogPost, BlogCategory as BlogCategoryType } from '@/types/blog';

const POSTS_PER_PAGE = 12;

function BlogCategoryContent() {
  const { slug } = useParams<{ slug: string }>();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategoryType[]>([]);
  const [category, setCategory] = useState<BlogCategoryType | null>(null);
  const [totalCount, setTotalCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    try {
      const [result, categoriesData] = await Promise.all([
        blogService.listByCategory(slug, currentPage, POSTS_PER_PAGE),
        blogService.getCategories(),
      ]);
      setPosts(result.data);
      setTotalCount(result.count);
      setCategory(result.category);
      setCategories(categoriesData);
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR] Failed to fetch category data:', error);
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
        title={category ? `${category.name} — Blog` : 'Category — Blog'}
        description={category?.description || `Browse posts in ${category?.name ?? 'this category'}.`}
        url={`https://satset.belajarcarabelajar.com/blog/category/${slug}`}
      />

      <main className="container mx-auto px-4 py-8 max-w-6xl">
        <div className="flex items-center gap-3 mb-6">
          <Link to="/blog">
            <Button variant="ghost" size="icon" aria-label="Back to blog">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <h1 className="text-3xl font-bold">
            {category?.name || 'Category'}
          </h1>
        </div>

        {category?.description && (
          <p className="text-muted-foreground mb-6">{category.description}</p>
        )}

        <div className="mb-6">
          <BlogCategoryFilter categories={categories} activeSlug={slug} />
        </div>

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
      </main>
    </>
  );
}

const BlogCategory = () => (
  <BlogErrorBoundary>
    <BlogCategoryContent />
  </BlogErrorBoundary>
);

export default BlogCategory;
