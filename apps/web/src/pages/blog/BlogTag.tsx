import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Tag } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogGrid } from '@/components/blog/BlogGrid';
import { BlogPagination } from '@/components/blog/BlogPagination';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { getTag, postsByTag } from '@/lib/blogContent';

const POSTS_PER_PAGE = 12;

function BlogTagContent({ slug }: { slug: string }) {
  const [currentPage, setCurrentPage] = useState(1);
  const tag = useMemo(() => getTag(slug), [slug]);
  const matches = useMemo(() => postsByTag(slug), [slug]);

  const totalPages = Math.ceil(matches.length / POSTS_PER_PAGE);
  const posts = matches.slice((currentPage - 1) * POSTS_PER_PAGE, currentPage * POSTS_PER_PAGE);

  return (
    <>
      <BlogSEO
        title={tag ? `#${tag.name} | Blog` : 'Tag | Blog'}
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

        {!tag ? (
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

const BlogTag = () => {
  const { slug = '' } = useParams<{ slug: string }>();
  // Keyed by slug, so another tag starts again on page 1.
  return (
    <BlogErrorBoundary>
      <BlogTagContent key={slug} slug={slug} />
    </BlogErrorBoundary>
  );
};

export default BlogTag;
