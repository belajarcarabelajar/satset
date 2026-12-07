/**
 * @file BlogGrid.tsx
 * @description Responsive grid layout that renders a list of `BlogCard`
 * components.  Displays an empty-state message when no posts are available.
 *
 * Key exports:
 * - `BlogGrid` — 1 / 2 / 3 column responsive post grid
 *
 * Related modules:
 * - `BlogCard` — card component rendered for each post
 * - `@/lib/blogContent` provides the `BlogEntry` type
 */

import type { BlogEntry } from '@/lib/blogContent';
import { BlogCard } from '@/components/blog/BlogCard';

/** Props for {@link BlogGrid}. */
interface BlogGridProps {
  /** Posts to display. An empty array renders the "No posts found" empty state. */
  posts: BlogEntry[];
}

/**
 * Responsive grid of blog post cards.
 *
 * Renders `posts` using a `1 → sm:2 → lg:3` column grid.  When the array is
 * empty a centred "No posts found" message is shown instead.
 *
 * @param props - See {@link BlogGridProps}.
 */
export function BlogGrid({ posts }: BlogGridProps) {
  if (posts.length === 0) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <p className="text-lg">No posts found</p>
        <p className="text-sm mt-1">Check back soon for new content.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
      {posts.map((post) => (
        <BlogCard key={post.slug} post={post} />
      ))}
    </div>
  );
}
