/**
 * @file BlogCard.tsx
 * @description Card component that renders a single blog post preview in the
 * blog listing grid: cover, category badge, title, excerpt, author, date and
 * estimated reading time.
 *
 * Related modules:
 * - `BlogGrid` renders a grid of `BlogCard` instances
 * - `@/lib/blogContent` provides the `BlogEntry` type
 */

import { Link } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Clock, Calendar } from 'lucide-react';
import type { BlogEntry } from '@/lib/blogContent';
import { BlogCover } from '@/components/blog/BlogCover';
import { BlogAuthor } from '@/components/blog/BlogAuthor';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';

interface BlogCardProps {
  post: BlogEntry;
}

/** Card-style blog post preview; the whole card is a link to the post. */
export function BlogCard({ post }: BlogCardProps) {
  const readingTime = calculateReadingTime(post.body);

  return (
    <Link to={`/blog/${post.slug}`} className="group block">
      <Card className="h-full overflow-hidden transition-shadow hover:shadow-lg">
        <BlogCover
          cover={post.cover}
          alt={post.title}
          className="aspect-video"
          keepFrameOnError
          imgClassName="h-full w-full object-cover transition-transform group-hover:scale-105"
        />
        <CardContent className="p-4 space-y-3">
          <Badge variant="secondary" className="text-xs">
            {post.category.name}
          </Badge>

          <h3 className="text-lg font-semibold leading-tight line-clamp-2 group-hover:text-primary transition-colors">
            {post.title}
          </h3>

          {post.excerpt && (
            <p className="text-sm text-muted-foreground line-clamp-3">
              {post.excerpt}
            </p>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
            <BlogAuthor name={post.author} />
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {formatBlogDate(post.date)}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                {readingTime} min read
              </span>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
