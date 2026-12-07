import { useMemo } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Clock, Calendar } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogMarkdown } from '@/components/blog/BlogMarkdown';
import { BlogRelatedPosts } from '@/components/blog/BlogRelatedPosts';
import { BlogShareButtons } from '@/components/blog/BlogShareButtons';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { BlogCover } from '@/components/blog/BlogCover';
import { BlogAuthor } from '@/components/blog/BlogAuthor';
import { getPost, relatedPosts } from '@/lib/blogContent';
import { toMediaUrl } from '@/lib/storageUrl';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';

function BlogPostContent() {
  const { slug = '' } = useParams<{ slug: string }>();
  const post = useMemo(() => getPost(slug), [slug]);
  const related = useMemo(() => relatedPosts(slug, 3), [slug]);

  if (!post) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] text-center px-4">
        <h2 className="text-2xl font-semibold mb-2">Post Not Found</h2>
        <p className="text-muted-foreground mb-6">
          The blog post you're looking for doesn't exist or has been removed.
        </p>
        <Link to="/blog">
          <Button>Back to Blog</Button>
        </Link>
      </div>
    );
  }

  const readingTime = calculateReadingTime(post.body);
  const postUrl = `https://satset.belajarcarabelajar.com/blog/${post.slug}`;

  return (
    <>
      <BlogSEO
        title={post.metaTitle || post.title}
        description={post.metaDescription || post.excerpt}
        image={toMediaUrl(post.cover)}
        url={postUrl}
        type="article"
        publishedAt={post.date}
        author={post.author}
      />

      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <Link to="/blog" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Blog
        </Link>

        <article>
          <header className="space-y-4 mb-8">
            <Link to={`/blog/category/${post.category.slug}`}>
              <Badge variant="secondary">{post.category.name}</Badge>
            </Link>

            <h1 className="text-3xl md:text-4xl font-bold leading-tight">
              {post.title}
            </h1>

            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              <BlogAuthor name={post.author} size="md" />
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {formatBlogDate(post.date)}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {readingTime} min read
              </span>
            </div>
          </header>

          <BlogCover
            key={post.slug}
            cover={post.cover}
            alt={post.title}
            className="rounded-lg mb-8"
            imgClassName="w-full object-cover"
            lazy={false}
          />

          <BlogMarkdown content={post.body} />

          {post.tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-8 pt-4 border-t">
              {post.tags.map((tag) => (
                <Link key={tag.slug} to={`/blog/tag/${tag.slug}`}>
                  <Badge variant="outline">{tag.name}</Badge>
                </Link>
              ))}
            </div>
          )}

          <div className="mt-6 pt-4 border-t">
            <BlogShareButtons url={postUrl} title={post.title} />
          </div>
        </article>

        <BlogRelatedPosts posts={related} />
      </main>
    </>
  );
}

const BlogPost = () => (
  <BlogErrorBoundary>
    <BlogPostContent />
  </BlogErrorBoundary>
);

export default BlogPost;
