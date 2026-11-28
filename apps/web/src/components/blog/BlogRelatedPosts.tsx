/**
 * @file BlogRelatedPosts.tsx
 * @description Horizontal grid of compact post cards shown at the bottom of a
 * blog post detail page.  Renders up to three related posts with featured image,
 * title, publication date, and reading time.
 *
 * Key exports:
 * - `BlogRelatedPosts` — returns `null` when the `posts` array is empty
 *
 * Related modules:
 * - `@/types/blog` — `BlogPost` type definition
 * - `@/utils/blogUtils` — `calculateReadingTime`, `formatBlogDate`
 * - Blog post detail page — fetches and passes related posts
 */

import { Link } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import type { BlogPost } from '@/types/blog';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';
import { Clock, Calendar } from 'lucide-react';
import { toMediaUrl } from '@/lib/storageUrl';

/** Props for {@link BlogRelatedPosts}. */
interface BlogRelatedPostsProps {
  /** Related posts to display. Returns `null` when empty. */
  posts: BlogPost[];
}

/**
 * Compact grid of related blog posts shown below the main post content.
 *
 * Renders up to three posts in a 1-column (mobile) / 3-column (desktop) grid.
 * Each card links to the related post and shows an optional featured image,
 * title, publication date, and reading-time estimate.
 * Returns `null` when no related posts are provided.
 *
 * @param props - See {@link BlogRelatedPostsProps}.
 */
export function BlogRelatedPosts({ posts }: BlogRelatedPostsProps) {
  if (posts.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold mb-4">Related Posts</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {posts.map((post) => {
          const imageUrl = toMediaUrl(post.featured_image);
          return (
            <Link key={post.id} to={`/blog/${post.slug}`} className="group">
              <Card className="h-full transition-shadow hover:shadow-md">
                {imageUrl && (
                  <div className="aspect-video overflow-hidden rounded-t-lg">
                    <img
                      src={imageUrl}
                      alt={post.title}
                      className="h-full w-full object-cover transition-transform group-hover:scale-105"
                      loading="lazy"
                    />
                  </div>
                )}
                <CardContent className="p-3 space-y-2">
                  <h3 className="text-sm font-medium line-clamp-2 group-hover:text-primary transition-colors">
                    {post.title}
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    {post.published_at && (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatBlogDate(post.published_at)}
                      </span>
                    )}
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {calculateReadingTime(post.content)} min
                    </span>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
