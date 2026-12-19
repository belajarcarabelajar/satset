/**
 * @file BlogRelatedPosts.tsx
 * @description Grid of compact post cards shown at the bottom of a blog post
 * page: cover, title, date and reading time. Returns `null` when empty.
 *
 * Related modules:
 * - `@/lib/blogContent` provides `BlogEntry` and `relatedPosts`
 * - `@/utils/blogUtils` provides `calculateReadingTime`, `formatBlogDate`
 */

import { Link } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import type { BlogEntry } from '@/lib/blogContent';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';
import { Clock, Calendar } from 'lucide-react';
import { BlogCover } from '@/components/blog/BlogCover';

interface BlogRelatedPostsProps {
  posts: BlogEntry[];
}

/** Compact grid of related blog posts shown below the main post content. */
export function BlogRelatedPosts({ posts }: BlogRelatedPostsProps) {
  if (posts.length === 0) return null;

  return (
    <section className="mt-12">
      <h2 className="text-xl font-semibold mb-4">Related Posts</h2>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {posts.map((post) => (
          <Link key={post.slug} to={`/blog/${post.slug}`} className="group">
            <Card className="h-full transition-shadow hover:shadow-md">
              <BlogCover
                cover={post.cover}
                alt={post.title}
                className="aspect-video rounded-t-lg"
                keepFrameOnError
                imgClassName="h-full w-full object-cover transition-transform group-hover:scale-105"
              />
              <CardContent className="p-3 space-y-2">
                <h3 className="text-sm font-medium line-clamp-2 group-hover:text-primary transition-colors">
                  {post.title}
                </h3>
                <div className="flex items-center gap-3 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {formatBlogDate(post.date)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {calculateReadingTime(post.body)} min
                  </span>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  );
}
