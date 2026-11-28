/**
 * @file BlogCategoryFilter.tsx
 * @description Horizontal list of category filter badges rendered above the blog
 * post grid.  Each badge links to the corresponding category slug URL.  The "All"
 * badge links back to the root `/blog` route.
 *
 * Key exports:
 * - `BlogCategoryFilter` — category navigation rendered as a `<nav>` landmark
 *
 * Related modules:
 * - `@/types/blog` — `BlogCategory` type definition
 * - Blog index and category pages — consumers of this component
 */

import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import type { BlogCategory } from '@/types/blog';
import { cn } from '@/lib/utils';

/** Props for {@link BlogCategoryFilter}. */
interface BlogCategoryFilterProps {
  /** All available blog categories to render as filter options. */
  categories: BlogCategory[];
  /** Slug of the currently active category, or `undefined` when viewing all posts. */
  activeSlug?: string;
}

/**
 * Horizontal category filter bar for the blog listing pages.
 *
 * Renders an "All" badge that links to `/blog` followed by one badge per
 * category.  The active category (or "All" when no slug is active) is rendered
 * with the `default` variant to visually indicate the current selection.
 *
 * @param props - See {@link BlogCategoryFilterProps}.
 */
export function BlogCategoryFilter({ categories, activeSlug }: BlogCategoryFilterProps) {
  return (
    <div className="flex flex-wrap gap-2" role="navigation" aria-label="Blog categories">
      <Link to="/blog">
        <Badge
          variant={!activeSlug ? 'default' : 'outline'}
          className={cn('cursor-pointer transition-colors', !activeSlug && 'bg-primary text-primary-foreground')}
        >
          All
        </Badge>
      </Link>
      {categories.map((category) => (
        <Link key={category.id} to={`/blog/category/${category.slug}`}>
          <Badge
            variant={activeSlug === category.slug ? 'default' : 'outline'}
            className={cn(
              'cursor-pointer transition-colors',
              activeSlug === category.slug && 'bg-primary text-primary-foreground'
            )}
          >
            {category.name}
          </Badge>
        </Link>
      ))}
    </div>
  );
}
