/**
 * @file BlogCard.tsx
 * @description Card component that renders a single blog post preview in the
 * blog listing grid.  Displays the featured image, category badge, title,
 * excerpt, author avatar, publication date, and estimated reading time.
 *
 * Key exports:
 * - `BlogCard` — navigates to `/blog/{post.slug}` on click
 *
 * Related modules:
 * - `BlogGrid` — renders a grid of `BlogCard` instances
 * - `@/types/blog` — `BlogPost` type definition
 * - `@/utils/blogUtils` — `calculateReadingTime`, `formatBlogDate`
 */

import { Link } from 'react-router';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Clock, Calendar } from 'lucide-react';
import type { BlogPost } from '@/types/blog';
import { toMediaUrl } from '@/lib/storageUrl';
import { calculateReadingTime, formatBlogDate } from '@/utils/blogUtils';

/** Props for {@link BlogCard}. */
interface BlogCardProps {
  /** The blog post data to render. */
  post: BlogPost;
}

/**
 * Card-style blog post preview that links to the full post.
 *
 * Renders a featured image (if present), category badge, title, excerpt, author
 * avatar with display name, publication date, and reading-time estimate.  The
 * entire card is a `<Link>` so the whole surface is keyboard- and click-navigable.
 *
 * @param props - See {@link BlogCardProps}.
 */
export function BlogCard({ post }: BlogCardProps) {
  const readingTime = calculateReadingTime(post.content);
  const imageUrl = toMediaUrl(post.featured_image);

  return (
    <Link to={`/blog/${post.slug}`} className="group block">
      <Card className="h-full overflow-hidden transition-shadow hover:shadow-lg">
        {imageUrl && (
          <div className="aspect-video overflow-hidden">
            <img
              src={imageUrl}
              alt={post.title}
              className="h-full w-full object-cover transition-transform group-hover:scale-105"
              loading="lazy"
            />
          </div>
        )}
        <CardContent className="p-4 space-y-3">
          {post.blog_categories && (
            <Badge variant="secondary" className="text-xs">
              {post.blog_categories.name}
            </Badge>
          )}

          <h3 className="text-lg font-semibold leading-tight line-clamp-2 group-hover:text-primary transition-colors">
            {post.title}
          </h3>

          {post.excerpt && (
            <p className="text-sm text-muted-foreground line-clamp-3">
              {post.excerpt}
            </p>
          )}

          <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
            <div className="flex items-center gap-2">
              {post.profiles && (
                <>
                  <Avatar className="h-5 w-5">
                    <AvatarImage src={post.profiles.avatar_url ?? undefined} />
                    <AvatarFallback className="text-[10px]">
                      {post.profiles.display_name?.charAt(0) ?? '?'}
                    </AvatarFallback>
                  </Avatar>
                  <span>{post.profiles.display_name}</span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              {post.published_at && (
                <span className="flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {formatBlogDate(post.published_at)}
                </span>
              )}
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
