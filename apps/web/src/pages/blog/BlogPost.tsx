import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ArrowLeft, Clock, Calendar } from 'lucide-react';
import { BlogSEO } from '@/components/blog/BlogSEO';
import { BlogMarkdown } from '@/components/blog/BlogMarkdown';
import { BlogRelatedPosts } from '@/components/blog/BlogRelatedPosts';
import { BlogShareButtons } from '@/components/blog/BlogShareButtons';
import { BlogErrorBoundary } from '@/components/blog/BlogErrorBoundary';
import { blogService } from '@/services/BlogService';
import { toMediaUrl } from '@/lib/storageUrl';
import type { BlogPost as BlogPostType } from '@/types/blog';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';

function BlogPostContent() {
  const { slug } = useParams<{ slug: string }>();
  const [post, setPost] = useState<BlogPostType | null>(null);
  const [relatedPosts, setRelatedPosts] = useState<BlogPostType[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!slug) return;

    const fetchPost = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const postData = await blogService.getBySlug(slug);
        setPost(postData);

        // Fetch related posts
        try {
          const related = await blogService.getRelatedPosts(postData.id);
          setRelatedPosts(related);
        } catch {
          // Related posts are optional — don't fail the page
        }
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    };

    void fetchPost();
  }, [slug]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (notFound || !post) {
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

  const readingTime = calculateReadingTime(post.content);
  const postUrl = `https://satset.belajarcarabelajar.com/blog/${post.slug}`;
  const featuredImageUrl = toMediaUrl(post.featured_image);

  return (
    <>
      <BlogSEO
        title={post.meta_title || post.title}
        description={post.meta_description || post.excerpt || ''}
        image={featuredImageUrl}
        url={postUrl}
        type="article"
        publishedAt={post.published_at}
        author={post.profiles?.display_name}
      />

      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <Link to="/blog" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-6">
          <ArrowLeft className="h-4 w-4 mr-1" />
          Back to Blog
        </Link>

        <article>
          <header className="space-y-4 mb-8">
            {post.blog_categories && (
              <Link to={`/blog/category/${post.blog_categories.slug}`}>
                <Badge variant="secondary">{post.blog_categories.name}</Badge>
              </Link>
            )}

            <h1 className="text-3xl md:text-4xl font-bold leading-tight">
              {post.title}
            </h1>

            <div className="flex items-center gap-4 text-sm text-muted-foreground">
              {post.profiles && (
                <div className="flex items-center gap-2">
                  <Avatar className="h-6 w-6">
                    <AvatarImage src={post.profiles.avatar_url ?? undefined} />
                    <AvatarFallback className="text-xs">
                      {post.profiles.display_name?.charAt(0) ?? '?'}
                    </AvatarFallback>
                  </Avatar>
                  <span>{post.profiles.display_name}</span>
                </div>
              )}
              {post.published_at && (
                <span className="flex items-center gap-1">
                  <Calendar className="h-4 w-4" />
                  {formatBlogDate(post.published_at)}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                {readingTime} min read
              </span>
            </div>
          </header>

          {featuredImageUrl && (
            <div className="rounded-lg overflow-hidden mb-8">
              <img
                src={featuredImageUrl}
                alt={post.title}
                className="w-full object-cover"
              />
            </div>
          )}

          <BlogMarkdown content={post.content} />

          {/* Tags */}
          {post.blog_post_tags && post.blog_post_tags.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-8 pt-4 border-t">
              {post.blog_post_tags.map((pt) =>
                pt.blog_tags ? (
                  <Link key={pt.tag_id} to={`/blog/tag/${pt.blog_tags.slug}`}>
                    <Badge variant="outline">{pt.blog_tags.name}</Badge>
                  </Link>
                ) : null
              )}
            </div>
          )}

          <div className="mt-6 pt-4 border-t">
            <BlogShareButtons url={postUrl} title={post.title} />
          </div>
        </article>

        <BlogRelatedPosts posts={relatedPosts} />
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
