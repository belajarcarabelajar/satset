/**
 * @file BlogPagination.tsx
 * @description Page-number navigation for the blog listing.  Renders previous /
 * next arrow buttons with a sliding window of up to five numbered page buttons
 * and ellipsis indicators for omitted pages.
 *
 * Key exports:
 * - `BlogPagination` — pagination control; returns `null` when `totalPages <= 1`
 *
 * Related modules:
 * - Blog index and category pages — control `currentPage` state and pass
 *   `onPageChange` to this component
 */

import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/** Props for {@link BlogPagination}. */
interface BlogPaginationProps {
  /** The currently active page number (1-indexed). */
  currentPage: number;
  /** Total number of pages available. */
  totalPages: number;
  /** Called with the target page number when the user clicks a page button. */
  onPageChange: (page: number) => void;
}

/**
 * Numeric pagination control for blog listing pages.
 *
 * Renders a `<nav>` with previous/next arrow buttons and a sliding window of
 * up to five numbered page buttons.  Ellipsis (`…`) is displayed when pages
 * are omitted at the start or end of the range.  Returns `null` when there is
 * only one page.
 *
 * @param props - See {@link BlogPaginationProps}.
 */
export function BlogPagination({ currentPage, totalPages, onPageChange }: BlogPaginationProps) {
  if (totalPages <= 1) return null;

  const pages: number[] = [];
  const maxVisible = 5;
  let start = Math.max(1, currentPage - Math.floor(maxVisible / 2));
  const end = Math.min(totalPages, start + maxVisible - 1);
  start = Math.max(1, end - maxVisible + 1);

  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  return (
    <nav className="flex items-center justify-center gap-1 mt-8" aria-label="Blog pagination">
      <Button
        variant="outline"
        size="icon"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage <= 1}
        aria-label="Previous page"
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>

      {start > 1 && (
        <>
          <Button variant="outline" size="sm" onClick={() => onPageChange(1)}>
            1
          </Button>
          {start > 2 && <span className="px-2 text-muted-foreground">…</span>}
        </>
      )}

      {pages.map((page) => (
        <Button
          key={page}
          variant={page === currentPage ? 'default' : 'outline'}
          size="sm"
          onClick={() => onPageChange(page)}
          aria-current={page === currentPage ? 'page' : undefined}
        >
          {page}
        </Button>
      ))}

      {end < totalPages && (
        <>
          {end < totalPages - 1 && <span className="px-2 text-muted-foreground">…</span>}
          <Button variant="outline" size="sm" onClick={() => onPageChange(totalPages)}>
            {totalPages}
          </Button>
        </>
      )}

      <Button
        variant="outline"
        size="icon"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage >= totalPages}
        aria-label="Next page"
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}
