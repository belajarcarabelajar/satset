/**
 * @file ForumBreadcrumb.tsx
 * @description Accessible breadcrumb navigation component for the community forum.
 * Renders an ordered list of `<BreadcrumbItem>` entries with chevron separators,
 * supporting both linked and plain-text items. The last item is marked with
 * `aria-current="page"`.
 *
 * @module components/forum
 */

import { Link } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** A single entry in the breadcrumb trail. */
interface BreadcrumbItem {
  /** Display label for the breadcrumb segment. */
  label: string;
  /** When provided the item becomes a `<Link>`. */
  href?: string;
}

/** Props for the {@link ForumBreadcrumb} component. */
interface ForumBreadcrumbProps {
  /** Ordered array of breadcrumb segments from root to current page. */
  items: BreadcrumbItem[];
  /** Additional Tailwind classes applied to the `<nav>` element. */
  className?: string;
}

/**
 * Renders breadcrumb navigation for forum pages.
 *
 * Renders as a horizontal scrollable `<nav>` on small screens.
 * Items with an `href` are rendered as React Router `<Link>` elements.
 *
 * @param props - {@link ForumBreadcrumbProps}
 */
const ForumBreadcrumb = ({ items, className }: ForumBreadcrumbProps) => {
  return (
    <nav
      aria-label="Breadcrumb"
      className={cn(
        'text-sm text-foreground/60 dark:text-foreground/70 mb-4 overflow-x-auto',
        className
      )}
    >
      <ol className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
        {items.map((item, index) => {
          const isLast = index === items.length - 1;

          return (
            <li key={index} className="flex items-center gap-1.5 sm:gap-2 min-w-0">
              {item.href ? (
                <Link
                  to={item.href}
                  className="hover:text-foreground transition-colors shrink-0"
                  aria-current={isLast ? 'page' : undefined}
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={cn(
                    'truncate',
                    isLast
                      ? 'text-foreground font-medium max-w-[140px] sm:max-w-[300px]'
                      : 'max-w-[100px] sm:max-w-none'
                  )}
                  aria-current={isLast ? 'page' : undefined}
                  title={item.label}
                >
                  {item.label}
                </span>
              )}
              {!isLast && (
                <ChevronRight
                  className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-foreground/40 shrink-0"
                  aria-hidden="true"
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
};

export default ForumBreadcrumb;
