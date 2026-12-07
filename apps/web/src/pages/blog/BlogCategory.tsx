import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ArrowLeft } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogGrid } from '@/components/blog/BlogGrid';
import { BlogPagination } from '@/components/blog/BlogPagination';
import { BlogCategoryFilter } from '@/components/blog/BlogCategoryFilter';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { getCategory, listCategories, postsByCategory } from '@/lib/blogContent';

const POSTS_PER_PAGE = 12;

function BlogCategoryContent({ slug }: { slug: string }) {
  const [currentPage, setCurrentPage] = useState(1);
  const category = useMemo(() => getCategory(slug), [slug]);
  const categories = useMemo(() => listCategories(), []);
  const matches = useMemo(() => postsByCategory(slug), [slug]);

  const totalPages = Math.ceil(matches.length / POSTS_PER_PAGE);
  const posts = matches.slice((currentPage - 1) * POSTS_PER_PAGE, currentPage * POSTS_PER_PAGE);

  return (
    <>
      <BlogSEO
        title={category ? `${category.name} | Blog` : 'Category | Blog'}
        description={`Browse posts in ${category?.name ?? 'this category'}.`}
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

        <div className="mb-6">
          <BlogCategoryFilter categories={categories} activeSlug={slug} />
        </div>

        <BlogGrid posts={posts} />
        <BlogPagination
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </main>
    </>
  );
}

const BlogCategory = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  // Keyed by slug, so another category starts again on page 1.
  return (
    <BlogErrorBoundary>
      <BlogCategoryContent key={slug} slug={slug} />
    </BlogErrorBoundary>
  );
};

export default BlogCategory;
