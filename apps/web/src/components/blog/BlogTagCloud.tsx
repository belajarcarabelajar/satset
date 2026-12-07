/**
 * @file BlogTagCloud.tsx
 * @description Compact tag cloud rendered in the blog sidebar.  Each tag is a
 * clickable badge that navigates to the `/blog/tag/{slug}` route.
 *
 * Key exports:
 * - `BlogTagCloud` — tag cloud; returns `null` when the `tags` array is empty
 *
 * Related modules:
 * - `@/lib/blogContent` provides the `BlogTerm` type
 * - Blog sidebar — consumer of this component
 */

import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import type { BlogTerm } from '@/lib/blogContent';

/** Props for {@link BlogTagCloud}. */
interface BlogTagCloudProps {
  /** Tags to display as clickable filter badges. */
  tags: BlogTerm[];
}

/**
 * Tag cloud rendered as a wrapped set of outline badge links.
 *
 * Each badge links to `/blog/tag/{tag.slug}`.  Returns `null` when the `tags`
 * array is empty to avoid rendering an empty section heading.
 *
 * @param props - See {@link BlogTagCloudProps}.
 */
export function BlogTagCloud({ tags }: BlogTagCloudProps) {
  if (tags.length === 0) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
        Tags
      </h3>
      <div className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <Link key={tag.slug} to={`/blog/tag/${tag.slug}`}>
            <Badge variant="outline" className="cursor-pointer hover:bg-accent transition-colors">
              {tag.name}
            </Badge>
          </Link>
        ))}
      </div>
    </div>
  );
}
